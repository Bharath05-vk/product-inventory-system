const fs = require("node:fs");
// Optional verified TLS for a managed/remote MySQL database.
function sslOptions() {
  return process.env.DB_SSL_CA ? {
    ssl: { ca: fs.readFileSync(process.env.DB_SSL_CA), rejectUnauthorized: true }
  } : {};
}
module.exports = { sslOptions };
