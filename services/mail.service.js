const nodemailer = require('nodemailer');
const config = require('../config');
const { InternalServerError } = require('../core/response/error-response');

let cachedTransporter = null;

function isConfigured() {
  return Boolean(config.mail.host && config.mail.user && config.mail.pass);
}

function getTransporter() {
  if (!isConfigured()) {
    throw new InternalServerError(
      'Hệ thống chưa cấu hình máy chủ gửi email (SMTP). Vui lòng điền SMTP_USER và SMTP_PASS trong file .env.'
    );
  }
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.secure || config.mail.port === 465,
      auth: {
        user: config.mail.user,
        pass: config.mail.pass,
      },
    });
  }
  return cachedTransporter;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const MailService = {
  isConfigured,

  async sendPasswordResetOtp({ to, displayName, otp, expiresInMinutes = 10 }) {
    const transporter = getTransporter();
    const safeName = escapeHtml(displayName || 'bạn');
    const safeOtp = escapeHtml(otp);

    const subject = `[Lumio · SmartRag] Mã OTP đặt lại mật khẩu: ${otp}`;
    const text = [
      `Xin chào ${displayName || 'bạn'},`,
      '',
      `Mã OTP xác nhận đặt lại mật khẩu tài khoản Lumio / SmartRag của bạn là: ${otp}`,
      `Mã có hiệu lực trong ${expiresInMinutes} phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.`,
      '',
      'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.',
    ].join('\n');

    const html = `
      <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f8f9fc;border-radius:14px;">
        <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:28px 24px;">
          <div style="font-size:13px;font-weight:700;color:#5236E2;letter-spacing:.04em;text-transform:uppercase;margin-bottom:8px;">
            Lumio · SmartRag
          </div>
          <h2 style="margin:0 0 12px;font-size:20px;color:#111827;">Khôi phục mật khẩu</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151;">
            Xin chào <strong>${safeName}</strong>,<br>
            Bạn vừa yêu cầu đặt lại mật khẩu. Vui lòng nhập mã OTP 6 chữ số dưới đây để tiếp tục:
          </p>
          <div style="text-align:center;margin:20px 0;">
            <div style="display:inline-block;padding:14px 28px;border-radius:12px;background:#f5f3ff;border:1.5px dashed #5236E2;font-size:30px;font-weight:800;letter-spacing:8px;color:#5236E2;font-family:monospace;">
              ${safeOtp}
            </div>
          </div>
          <p style="margin:0 0 8px;font-size:13px;color:#4b5563;">
            • Mã có hiệu lực trong <strong>${expiresInMinutes} phút</strong>.<br>
            • Tuyệt đối không chia sẻ mã OTP này cho bất kỳ ai.
          </p>
          <p style="margin:16px 0 0;font-size:12px;color:#9ca3af;">
            Nếu bạn không yêu cầu đặt lại mật khẩu, bạn có thể bỏ qua email này.
          </p>
        </div>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: config.mail.from,
        to,
        subject,
        text,
        html,
      });
    } catch (err) {
      throw new InternalServerError(
        `Không thể gửi email OTP (${err.message || 'lỗi kết nối SMTP'}). Vui lòng kiểm tra lại cấu hình SMTP trong .env.`
      );
    }
  },
};

module.exports = MailService;
