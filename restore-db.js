// Restore ONLY a trusted StockFlow backup into a new database, never the current database.
// Usage: node --env-file=.env restore-db.js "C:\backups\stockflow.sql" inventory_restore
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const mysql = require("mysql2/promise");
const { TABLES, databaseName, connectionArgs, clientEnv } = require("./backup");
const { sslOptions } = require("./db-config");

async function restore() {
  const [file, requested] = process.argv.slice(2);
  if (!file || !requested || !/\.sql$/i.test(file) || !fs.statSync(file).isFile())
    throw new Error("Usage: node --env-file=.env restore-db.js backup.sql inventory_restore");
  const target = databaseName(requested);
  const source = databaseName(process.env.DB_NAME);
  if (target.toLowerCase() === source.toLowerCase())
    throw new Error("Choose a NEW database name, not the current database.");
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, ...sslOptions()
  });
  try {
    const [exists] = await connection.execute(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE LOWER(SCHEMA_NAME)=LOWER(?)", [target]);
    if (exists.length) throw new Error("Target database already exists. Choose another new name.");
    await connection.query("CREATE DATABASE `" + target + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
    console.log("Created new database: " + target);
    await new Promise((resolve,reject) => {
      const child = spawn(process.env.MYSQL_PATH || "mysql",
        [...connectionArgs(), "--binary-mode", "--default-character-set=utf8mb4", "--database=" + target],
        { env: clientEnv(), shell:false, windowsHide:true, stdio:["pipe","ignore","inherit"] });
      const input=fs.createReadStream(file);
      child.on("error", reject);
      input.on("error", error=>{child.kill();reject(error);});
      child.stdin.on("error", error=>{child.kill();reject(error);});
      child.on("close", code=>code===0?resolve():reject(new Error("MySQL import failed. The new database may be incomplete; do not switch .env.")));
      input.pipe(child.stdin);
    });
    await connection.query("USE `" + target + "`");
    const [tables]=await connection.query("SHOW TABLES");
    const names=new Set(tables.map(t=>Object.values(t)[0]));
    if(TABLES.some(t=>!names.has(t))) throw new Error("Backup is missing Stage 4 tables. Do not switch .env.");
    await connection.query("SELECT attachment_name, attachment FROM email_history LIMIT 0");
    // Never send restored pending email automatically.
    await connection.query("UPDATE email_preferences SET stock_enabled=0,orders_enabled=0,reminders_enabled=0 WHERE id=1");
    await connection.query("UPDATE email_history SET status='failed',error='Restored backup: review before retrying' WHERE status IN ('pending','sending')");
    console.log("Restore verified: all application tables are present.");
    console.log("Stop StockFlow, set DB_NAME=" + target + " and EMAIL_WORKER_ENABLED=false in .env, then restart and verify data.");
    console.log("The original database was not overwritten. Keep the backup private.");
  } finally { await connection.end(); }
}
restore().catch(error=>{console.error("Restore stopped:",error.message);process.exitCode=1;}).finally(()=>process.exit(process.exitCode||0));
