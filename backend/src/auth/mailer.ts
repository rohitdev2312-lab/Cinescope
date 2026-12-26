import nodemailer from "nodemailer";
import type { PasswordResetMailer } from "./router.ts";

export function createPasswordResetMailerFromEnv(): PasswordResetMailer | undefined {
  const host = process.env.SMTP_HOST;
  const portValue = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM;
  const hasConfiguration = [host, user, password, from].some(Boolean);
  if (!hasConfiguration) return undefined;
  if (!host || !portValue || !user || !password || !from) {
    throw new Error("SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM must all be configured.");
  }
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be an integer between 1 and 65535.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    auth: { user, pass: password },
  });
  const safeResetUrl = (url: string) => url
    .replaceAll("&", "&amp;")
    .replaceAll("\"", "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

  return {
    async sendPasswordReset(email, resetUrl) {
      const escapedUrl = safeResetUrl(resetUrl);
      await transporter.sendMail({
        from,
        to: email,
        subject: "Reset your CineScope password",
        text: `Use this link to reset your CineScope password. It expires in 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<p>Use this link to reset your CineScope password. It expires in 30 minutes:</p><p><a href="${escapedUrl}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
      });
    },
  };
}
