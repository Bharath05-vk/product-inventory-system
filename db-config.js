const fs = require("node:fs");
// Optional verified TLS for a managed/cloud MySQL database.
// Never disables certificate verification (rejectUnauthorized is always true).
function sslOptions() {
  if (process.env.DB_SSL_CA) {
    return {
      ssl: { ca: fs.readFileSync(process.env.DB_SSL_CA), rejectUnauthorized: true }
    };
  }
  if (process.env.DB_SSL_CA_PEM) {
    return {
      ssl: { ca: process.env.DB_SSL_CA_PEM.replace(/\\n/g, "\n"), rejectUnauthorized: true }
    };
  }
  if (process.env.DB_SSL === "true") {
    return {
      ssl: { rejectUnauthorized: true }
    };
  }
  return {};
}
module.exports = { sslOptions };
