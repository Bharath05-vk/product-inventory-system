// Same-origin API and security headers; development Vite proxy remains supported.
const production = process.env.NODE_ENV === "production";
const origins = new Set(["http://localhost:3000", "http://127.0.0.1:3000",
  "http://localhost:5173", "http://127.0.0.1:5173"]);
if (production) origins.clear();
const configuredOrigins = [process.env.APP_ORIGIN, process.env.TRUSTED_ORIGINS]
  .filter(Boolean)
  .flatMap(value => value.split(","))
  .map(value => value.trim())
  .filter(Boolean);
for (const entry of configuredOrigins) {
  const url = new URL(entry);
  if (production && url.protocol !== "https:") throw new Error("Production APP_ORIGIN must use HTTPS");
  origins.add(url.origin);
}
function headers(req,res,next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (production) {
    res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
  next();
}
function apiSecurity(req,res,next) {
  res.setHeader("Cache-Control","no-store");
  if (!["GET","HEAD","OPTIONS"].includes(req.method)) {
    if (req.headers["sec-fetch-site"] === "cross-site" ||
      (req.headers.origin && !origins.has(req.headers.origin))) {
      return res.status(403).json({message:"Request from an untrusted origin"});
    }
  }
  next();
}
module.exports = { production, headers, apiSecurity };
