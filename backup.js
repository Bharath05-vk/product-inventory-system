// Local MySQL backup. Only the application's data tables, never login sessions.
const { spawn } = require("node:child_process");
const { rateLimit } = require("express-rate-limit");
const express = require("express");
const { safe, problem } = require("./orders");
const { logAudit } = require("./audit");
const db = require("./db");

const TABLES = [
  "categories", "products", "users", "business_partners", "tax_rates",
  "inventory_orders", "inventory_order_items", "inventory_payments", "stock_movements",
  "order_returns", "order_return_items", "app_settings", "notification_reads",
  "audit_logs", "email_preferences", "email_history"
];
function databaseName(value) {
  if (!/^[A-Za-z0-9_]{1,64}$/.test(value || "")) throw new Error("Use a database name containing letters, digits or underscores.");
  return value;
}
function connectionArgs() {
  const args = ["--no-defaults", "--protocol=TCP", "--host=" + (process.env.DB_HOST || "127.0.0.1"),
    "--port=" + (process.env.DB_PORT || "3306"), "--user=" + process.env.DB_USER];
  if (process.env.DB_SSL_CA) args.push("--ssl-mode=VERIFY_IDENTITY", "--ssl-ca=" + process.env.DB_SSL_CA);
  return args;
}
function clientEnv() {
  // Keep passwords out of command-line arguments and strip application secrets.
  const env = { ...process.env, MYSQL_PWD: process.env.DB_PASSWORD || "" };
  for (const key of ["DB_PASSWORD", "SESSION_SECRET", "EMAIL_PASS", "ADMIN_SIGNUP_CODE", "STAFF_SIGNUP_CODE"]) delete env[key];
  return env;
}
function backupDatabase() {
  return new Promise((resolve, reject) => {
    const name = databaseName(process.env.DB_NAME);
    const child = spawn(process.env.MYSQLDUMP_PATH || "mysqldump",
      [...connectionArgs(), "--single-transaction", "--quick", "--no-tablespaces",
        "--set-gtid-purged=OFF", "--column-statistics=0", "--skip-add-drop-table",
        "--skip-lock-tables", "--skip-triggers", "--hex-blob", "--default-character-set=utf8mb4", name, ...TABLES],
      { env: clientEnv(), windowsHide: true, shell: false, stdio: ["ignore", "pipe", "pipe"] });
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => {
      child.kill();
      reject(problem(504, "Backup timed out. Use MySQL Workbench for a larger database."));
    }, 120000);
    child.stdout.on("data", chunk => {
      size += chunk.length;
      if (size > 100 * 1024 * 1024) {
        child.kill();
        reject(problem(413, "Backup exceeds 100 MB. Use MySQL Workbench instead."));
      } else chunks.push(chunk);
    });
    child.stderr.resume(); // Avoid returning server details or credentials to the browser.
    child.on("error", () => {
      clearTimeout(timer);
      reject(problem(503, "MySQL backup tool unavailable. Check MYSQLDUMP_PATH in .env."));
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code !== 0 || !size) return reject(problem(500, "Backup failed. Check MySQL permissions and mysqldump setup."));
      resolve(Buffer.concat(chunks));
    });
  });
}
const router = express.Router();
router.get("/backup", rateLimit({windowMs:60000,limit:2,message:{message:"Wait a minute before downloading another backup."}}),
  safe(async (req,res) => {
    if (process.env.NODE_ENV === "production" && process.env.ENABLE_DB_BACKUP !== "true")
      throw problem(403, "Online backup is disabled. Use your database provider's backup tools.");
    const dump = await backupDatabase();
    await logAudit(db, req.inventoryUser, "Download database backup", "Application tables");
    const today = new Date().toISOString().replace(/[:.]/g, "-");
    res.type("application/sql").attachment("stockflow-" + today + ".sql").send(dump);
  }));
module.exports = { router, TABLES, databaseName, connectionArgs, clientEnv, backupDatabase };
