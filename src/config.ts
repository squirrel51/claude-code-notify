import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// 加载.env文件
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = join(__dirname, '..', '.env');
dotenv.config({ path: envPath });

export interface Config {
  // Gemini API配置
  geminiApiKey: string;

  // 摘要配置
  summaryMaxLength: number;
  summaryFormat: 'structured' | 'classic';

  // SMTP配置
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
  };

  // 邮件配置
  email: {
    from: string;
    to: string[];
  };

  // 功能开关
  notificationEnabled: boolean;
  emailEnabled: boolean;

  // 调试模式
  debug: boolean;
}

/**
 * 加载并验证配置
 */
export function loadConfig(): Config {
  const config: Config = {
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    summaryMaxLength: parseInt(process.env.SUMMARY_MAX_LENGTH || '100', 10),
    summaryFormat: (process.env.SUMMARY_FORMAT === 'classic' ? 'classic' : 'structured'),
    smtp: {
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
      },
    },
    email: {
      from: process.env.EMAIL_FROM || process.env.SMTP_USER || '',
      to: (process.env.EMAIL_TO || '').split(',').map(e => e.trim()).filter(e => e),
    },
    notificationEnabled: process.env.NOTIFICATION_ENABLED !== 'false',
    emailEnabled: process.env.EMAIL_ENABLED !== 'false',
    debug: process.env.DEBUG === 'true',
  };

  // 验证必需配置
  if (!config.geminiApiKey) {
    throw new Error('缺少GEMINI_API_KEY环境变量');
  }

  if (config.emailEnabled) {
    if (!config.smtp.auth.user || !config.smtp.auth.pass) {
      throw new Error('邮件功能已启用，但缺少SMTP认证信息');
    }
    if (config.email.to.length === 0) {
      throw new Error('邮件功能已启用，但未配置收件人（EMAIL_TO）');
    }
  }

  return config;
}

/**
 * 调试日志输出
 */
export function debugLog(message: string, ...args: any[]) {
  const config = loadConfig();
  if (config.debug) {
    console.error('[DEBUG]', message, ...args);
  }
}
