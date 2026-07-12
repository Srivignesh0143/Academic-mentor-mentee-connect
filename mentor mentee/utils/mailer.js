const nodemailer = require('nodemailer');
const dotenv = require('dotenv');
dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT) : undefined,
  secure: process.env.SMTP_SECURE === 'true',
  auth: process.env.SMTP_USER ? {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  } : undefined
});

async function sendMail({ to, subject, text, html }) {
  if (!process.env.SMTP_HOST || !process.env.FROM_EMAIL) {
    console.warn('Mailer not configured (SMTP_HOST or FROM_EMAIL missing). Skipping email:', subject, 'to', to);
    return;
  }

  const msg = {
    from: process.env.FROM_EMAIL,
    to,
    subject,
    text,
    html
  };

  try {
    const info = await transporter.sendMail(msg);
    console.log('Email sent:', info.messageId, 'to', to);
    return info;
  } catch (err) {
    console.error('Failed to send email to', to, err.message || err);
    throw err;
  }
}

module.exports = { sendMail };
