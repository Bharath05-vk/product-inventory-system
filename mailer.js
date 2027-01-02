const nodemailer = require("nodemailer");

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const EMAIL_PATTERN = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

let smtpTransporter = null;

function isValidAddress(email) {
  return typeof email === "string" && email.length <= 150 && EMAIL_PATTERN.test(email.trim());
}

function getEmailMode() {
  const mode = (process.env.EMAIL_MODE || "smtp").trim().toLowerCase();
  if (mode !== "smtp" && mode !== "brevo") {
    throw new Error(`Unsupported EMAIL_MODE "${mode}". Use "smtp" or "brevo".`);
  }
  return mode;
}

function getSenderName() {
  return (process.env.EMAIL_FROM_NAME || "StockFlow").trim() || "StockFlow";
}

function getSenderAddress(mode = getEmailMode()) {
  const explicitFrom = process.env.EMAIL_FROM?.trim();
  if (mode === "brevo") {
    // Cloud email APIs require a valid, provider-verified sender address.
    return isValidAddress(explicitFrom) ? explicitFrom : "";
  }
  // SMTP mode falls back to EMAIL_USER when EMAIL_FROM is unset.
  const fallback = explicitFrom || process.env.EMAIL_USER?.trim() || "";
  return isValidAddress(fallback) ? fallback : "";
}

function isEmailConfigured() {
  let mode;
  try {
    mode = getEmailMode();
  } catch {
    return false;
  }
  const sender = getSenderAddress(mode);
  if (!sender) return false;
  if (mode === "brevo") {
    return Boolean(process.env.BREVO_API_KEY?.trim());
  }
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
}

// Lazily configure Gmail/standard SMTP so cloud API mode does not require SMTP vars.
function getSmtpTransporter() {
  if (!smtpTransporter) {
    smtpTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000,
      port: Number(process.env.EMAIL_PORT),
      secure: Number(process.env.EMAIL_PORT) === 465,
      requireTLS: Number(process.env.EMAIL_PORT) !== 465,

      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });
  }
  return smtpTransporter;
}

async function sendViaBrevo(to, subject, html, attachments = []) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = getSenderAddress("brevo");
  if (!apiKey) throw new Error("BREVO_API_KEY is not configured.");
  if (!senderEmail) throw new Error("EMAIL_FROM must be a valid provider-verified sender address for EMAIL_MODE=brevo.");

  const payload = {
    sender: {
      name: getSenderName(),
      email: senderEmail
    },
    to: [{ email: to }],
    subject,
    htmlContent: html
  };

  if (attachments.length > 0) {
    payload.attachment = attachments.map(item => ({
      name: item.filename,
      content: Buffer.isBuffer(item.content)
        ? item.content.toString("base64")
        : Buffer.from(item.content).toString("base64")
    }));
  }

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    let reason = `HTTP ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody?.message) reason += ` - ${String(errorBody.message).slice(0, 200)}`;
    } catch {
      // Keep generic HTTP status if response body is not JSON.
    }
    throw new Error(`Brevo API error: ${reason}`);
  }

  const data = await response.json().catch(() => ({}));
  console.log("Email accepted (Brevo):", data.messageId || "ok");
  return data;
}

// Verify active email transport configuration
async function verifyEmail() {
  const mode = getEmailMode();
  if (mode === "brevo") {
    if (!isEmailConfigured()) {
      throw new Error("Brevo email mode requires BREVO_API_KEY and a valid EMAIL_FROM address.");
    }
    console.log("Brevo email API configured (sender verified externally).");
    return;
  }
  await getSmtpTransporter().verify();
  console.log("Email server connected successfully!");
}

// Send email using the selected EMAIL_MODE ("smtp" default, or "brevo")
async function sendEmail(to, subject, html, attachments = []) {
  const mode = getEmailMode();
  if (mode === "brevo") {
    return sendViaBrevo(to, subject, html, attachments);
  }

  const senderEmail = getSenderAddress("smtp");
  if (!senderEmail) throw new Error("EMAIL_FROM or EMAIL_USER must be a valid email address for SMTP mode.");

  const info = await getSmtpTransporter().sendMail({
    from: `"${getSenderName()}" <${senderEmail}>`,
    to,
    subject,
    html,
    attachments
  });

  console.log("Email accepted:", info.messageId);

  return info;
}

module.exports = {
  getEmailMode,
  getSenderAddress,
  isEmailConfigured,
  verifyEmail,
  sendEmail
};
