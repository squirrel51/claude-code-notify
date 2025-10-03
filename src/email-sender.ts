import nodemailer from 'nodemailer';
import { debugLog, loadConfig } from './config.js';

/**
 * 发送电子邮件
 * @param subject 邮件主题
 * @param htmlContent HTML格式的邮件内容
 * @param textContent 纯文本格式的邮件内容（备用）
 */
export async function sendEmail(
  subject: string,
  htmlContent: string,
  textContent?: string
): Promise<void> {
  const config = loadConfig();

  debugLog('准备发送邮件:', {
    subject,
    from: config.email.from,
    to: config.email.to,
  });

  // 创建邮件传输对象
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure, // true for 465, false for other ports
    auth: {
      user: config.smtp.auth.user,
      pass: config.smtp.auth.pass,
    },
  });

  try {
    // 发送邮件
    const info = await transporter.sendMail({
      from: `"Claude Code 通知" <${config.email.from}>`,
      to: config.email.to.join(', '),
      subject,
      text: textContent || htmlContent.replace(/<[^>]*>/g, ''), // 如果没有提供纯文本，从HTML中提取
      html: htmlContent,
    });

    debugLog('邮件发送成功:', info.messageId);
    console.error(`✓ 邮件已发送至: ${config.email.to.join(', ')}`);

  } catch (error) {
    console.error('发送邮件失败:', error);
    throw error;
  }
}

/**
 * 发送摘要邮件
 * @param summary 摘要内容
 * @param subject 邮件主题
 * @param originalContent 原始完整内容（可选）
 */
export async function sendSummaryEmail(
  summary: string,
  subject: string,
  originalContent?: string
): Promise<void> {
  // 构建HTML邮件内容
  const htmlContent = buildEmailHtml(summary, originalContent);

  // 构建纯文本内容
  const textContent = buildEmailText(summary, originalContent);

  await sendEmail(subject, htmlContent, textContent);
}

/**
 * 构建HTML格式的邮件内容
 */
function buildEmailHtml(summary: string, originalContent?: string): string {
  const timestamp = new Date().toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Claude Code 回复摘要</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 800px;
      margin: 0 auto;
      padding: 20px;
      background-color: #f5f5f5;
    }
    .container {
      background-color: white;
      border-radius: 8px;
      padding: 30px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    h1 {
      color: #2c3e50;
      border-bottom: 3px solid #3498db;
      padding-bottom: 10px;
      margin-bottom: 20px;
    }
    .summary {
      background-color: #e8f4f8;
      border-left: 4px solid #3498db;
      padding: 15px;
      margin: 20px 0;
      border-radius: 4px;
    }
    .meta {
      color: #7f8c8d;
      font-size: 0.9em;
      margin-top: 20px;
      padding-top: 20px;
      border-top: 1px solid #ecf0f1;
    }
    .original {
      margin-top: 30px;
      padding: 15px;
      background-color: #f8f9fa;
      border-radius: 4px;
      max-height: 300px;
      overflow-y: auto;
    }
    .original h2 {
      margin-top: 0;
      color: #555;
      font-size: 1.1em;
    }
    .original pre {
      white-space: pre-wrap;
      word-wrap: break-word;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 0.9em;
      line-height: 1.4;
    }
    .footer {
      margin-top: 30px;
      text-align: center;
      color: #95a5a6;
      font-size: 0.85em;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>📋 Claude Code 回复摘要</h1>

    <div class="summary">
      <p>${escapeHtml(summary)}</p>
    </div>

    <div class="meta">
      <p>⏰ 生成时间: ${timestamp}</p>
    </div>

    ${originalContent ? `
    <div class="original">
      <h2>原始回复内容</h2>
      <pre>${escapeHtml(originalContent)}</pre>
    </div>
    ` : ''}

    <div class="footer">
      <p>此邮件由 Claude Code Response Hook 自动生成</p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * 构建纯文本格式的邮件内容
 */
function buildEmailText(summary: string, originalContent?: string): string {
  const timestamp = new Date().toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  let text = `Claude Code 回复摘要\n`;
  text += `${'='.repeat(50)}\n\n`;
  text += `${summary}\n\n`;
  text += `生成时间: ${timestamp}\n`;

  if (originalContent) {
    text += `\n${'='.repeat(50)}\n`;
    text += `原始回复内容\n`;
    text += `${'='.repeat(50)}\n\n`;
    text += `${originalContent}\n`;
  }

  text += `\n${'='.repeat(50)}\n`;
  text += `此邮件由 Claude Code Response Hook 自动生成\n`;

  return text;
}

/**
 * HTML转义，防止XSS
 */
function escapeHtml(text: string): string {
  const map: { [key: string]: string } = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };

  return text.replace(/[&<>"']/g, (m) => map[m]);
}
