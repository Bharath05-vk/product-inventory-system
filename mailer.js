const nodemailer = require("nodemailer");

// Configure Gmail SMTP
const transporter = nodemailer.createTransport({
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

// Verify SMTP connection
async function verifyEmail() {
  await transporter.verify();
  console.log("Email server connected successfully!");
}

// Send email
async function sendEmail(to, subject, html, attachments = []) {

  const info = await transporter.sendMail({
    from: `"StockFlow" <${process.env.EMAIL_USER}>`,
    to: to,
    subject: subject,
    html: html,
    attachments
  });

  console.log("Email accepted:", info.messageId);

  return info;
}

module.exports = {
  verifyEmail,
  sendEmail
};
