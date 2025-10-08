import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// 加载.env文件
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = join(__dirname, '..', '.env');
dotenv.config({ path: envPath });

export interface Config {
  // DeepSeek API配置
  deepseekApiKey: string;
  deepseekApiBaseUrl: string;
  deepseekModel: string;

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

  // 代码审查配置
  review: {
    enabled: boolean;
    autoTrigger: boolean;
    saveReport: boolean;
    sendEmail: boolean;
    minChanges: number;
    checkers: {
      git: { enabled: boolean; timeout?: number; args?: string[] };
      typescript: { enabled: boolean; timeout?: number; args?: string[] };
      eslint: { enabled: boolean; timeout?: number; args?: string[] };
      prettier: { enabled: boolean; timeout?: number; args?: string[] };
      customRules: { enabled: boolean; timeout?: number; args?: string[] };
      ai: { enabled: boolean; timeout?: number; args?: string[] };
    };
  };

  // 性能配置
  performance: {
    maxFileSizeMB: number;
    maxFileSize: number;  // 字节
  };

  // 调试模式
  debug: boolean;
}

/**
 * 加载并验证配置
 */
export function loadConfig(): Config {
  const config: Config = {
    deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
    deepseekApiBaseUrl: process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com',
    deepseekModel: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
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
    review: {
      enabled: process.env.REVIEW_ENABLED === 'true',
      autoTrigger: process.env.REVIEW_AUTO_TRIGGER !== 'false',
      saveReport: process.env.REVIEW_SAVE_REPORT !== 'false',
      sendEmail: process.env.REVIEW_SEND_EMAIL === 'true',
      minChanges: parseInt(process.env.REVIEW_MIN_CHANGES || '1', 10),
      checkers: {
        git: {
          enabled: process.env.REVIEW_GIT_ENABLED !== 'false',
        },
        typescript: {
          enabled: process.env.REVIEW_TYPESCRIPT_ENABLED !== 'false',
        },
        eslint: {
          enabled: process.env.REVIEW_ESLINT_ENABLED !== 'false',
        },
        prettier: {
          enabled: process.env.REVIEW_PRETTIER_ENABLED !== 'false',
        },
        customRules: {
          enabled: process.env.REVIEW_CUSTOM_RULES_ENABLED !== 'false',
        },
        ai: {
          enabled: process.env.REVIEW_AI_ENABLED !== 'false',
        },
      },
    },
    performance: {
      maxFileSizeMB: parseInt(process.env.MAX_FILE_SIZE_MB || '5', 10),
      maxFileSize: parseInt(process.env.MAX_FILE_SIZE_MB || '5', 10) * 1024 * 1024,
    },
    debug: process.env.DEBUG === 'true',
  };

  // 验证必需配置
  if (!config.deepseekApiKey) {
    throw new Error('缺少DEEPSEEK_API_KEY环境变量');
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
