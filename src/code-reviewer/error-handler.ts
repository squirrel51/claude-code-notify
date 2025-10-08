/**
 * 错误处理与友好提示模块
 */

import { debugLog } from '../config.js';

/**
 * 错误类型枚举
 */
export enum ErrorType {
  GIT_NOT_REPOSITORY = 'GIT_NOT_REPOSITORY',
  GIT_NO_CHANGES = 'GIT_NO_CHANGES',
  TYPESCRIPT_ERROR = 'TYPESCRIPT_ERROR',
  ESLINT_ERROR = 'ESLINT_ERROR',
  AI_API_ERROR = 'AI_API_ERROR',
  FILE_TOO_LARGE = 'FILE_TOO_LARGE',
  CONFIG_ERROR = 'CONFIG_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}

/**
 * 友好错误消息映射
 */
const ERROR_MESSAGES: Record<ErrorType, { title: string; message: string; solution: string }> = {
  [ErrorType.GIT_NOT_REPOSITORY]: {
    title: '❌ Git 仓库错误',
    message: '当前目录不是 Git 仓库',
    solution: '请在 Git 仓库中运行代码审查，或运行 `git init` 初始化仓库',
  },
  [ErrorType.GIT_NO_CHANGES]: {
    title: 'ℹ️ 无代码变更',
    message: '没有发现代码变更',
    solution: '请修改代码后再运行审查，或使用 `git add` 暂存变更',
  },
  [ErrorType.TYPESCRIPT_ERROR]: {
    title: '⚠️ TypeScript 检查失败',
    message: 'TypeScript 类型检查发现错误',
    solution:
      '请修复 TypeScript 错误后重新审查，或临时禁用 TypeScript 检查：\n  REVIEW_TYPESCRIPT_ENABLED=false',
  },
  [ErrorType.ESLINT_ERROR]: {
    title: '⚠️ ESLint 检查失败',
    message: 'ESLint 代码规范检查发现错误',
    solution:
      '请修复 ESLint 错误后重新审查，或临时禁用 ESLint 检查：\n  REVIEW_ESLINT_ENABLED=false',
  },
  [ErrorType.AI_API_ERROR]: {
    title: '⚠️ AI 审查服务不可用',
    message: 'Gemini API 调用失败',
    solution:
      '可能的原因：\n  1. API 密钥无效或过期\n  2. 网络连接问题\n  3. API 配额已用完\n  请检查 GEMINI_API_KEY 配置或稍后重试',
  },
  [ErrorType.FILE_TOO_LARGE]: {
    title: 'ℹ️ 文件过大',
    message: '部分文件超过大小限制，已跳过',
    solution: '如需审查大文件，请调整配置：\n  MAX_FILE_SIZE_MB=10',
  },
  [ErrorType.CONFIG_ERROR]: {
    title: '❌ 配置错误',
    message: '配置文件存在错误',
    solution: '请检查 .env 文件配置，参考 .env.example 示例',
  },
  [ErrorType.UNKNOWN_ERROR]: {
    title: '❌ 未知错误',
    message: '发生了未预期的错误',
    solution: '请检查错误详情或联系开发者',
  },
};

/**
 * 格式化友好的错误消息
 */
export function formatFriendlyError(type: ErrorType, details?: string): string {
  const error = ERROR_MESSAGES[type];

  let message = `\n${error.title}\n`;
  message += `${'='.repeat(50)}\n\n`;
  message += `📝 ${error.message}\n\n`;

  if (details) {
    message += `🔍 详细信息：\n${details}\n\n`;
  }

  message += `💡 解决方案：\n${error.solution}\n`;
  message += `\n${'='.repeat(50)}\n`;

  return message;
}

/**
 * 自定义错误类
 */
export class ReviewError extends Error {
  constructor(
    public readonly type: ErrorType,
    public readonly details?: string,
    public readonly originalError?: Error
  ) {
    super(formatFriendlyError(type, details));
    this.name = 'ReviewError';

    // 记录详细错误日志
    debugLog('ReviewError:', {
      type,
      details,
      originalError: originalError?.message,
      stack: originalError?.stack,
    });
  }

  /**
   * 获取友好的错误消息
   */
  getFriendlyMessage(): string {
    return formatFriendlyError(this.type, this.details);
  }

  /**
   * 是否是致命错误（需要中断流程）
   */
  isFatal(): boolean {
    return [ErrorType.GIT_NOT_REPOSITORY, ErrorType.CONFIG_ERROR].includes(this.type);
  }
}

/**
 * 包装函数执行，捕获并转换错误
 */
export async function withFriendlyError<T>(
  fn: () => Promise<T>,
  errorType: ErrorType,
  errorDetails?: string
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new ReviewError(
      errorType,
      errorDetails || (error instanceof Error ? error.message : String(error)),
      error instanceof Error ? error : undefined
    );
  }
}

/**
 * 显示进度提示
 */
export function showProgress(step: number, total: number, message: string): void {
  const percent = Math.round((step / total) * 100);
  const progressBar =
    '▓'.repeat(Math.floor(percent / 5)) + '░'.repeat(20 - Math.floor(percent / 5));
  console.error(`\n[${step}/${total}] ${progressBar} ${percent}% - ${message}`);
}

/**
 * 显示成功消息
 */
export function showSuccess(message: string): void {
  console.error(`\n✅ ${message}\n`);
}

/**
 * 显示警告消息
 */
export function showWarning(message: string): void {
  console.error(`\n⚠️ ${message}\n`);
}

/**
 * 显示信息消息
 */
export function showInfo(message: string): void {
  console.error(`\nℹ️ ${message}\n`);
}

/**
 * 解析常见错误并提供友好提示
 */
export function parseCommonError(error: unknown): ReviewError {
  if (error instanceof ReviewError) {
    return error;
  }

  if (error instanceof Error) {
    // Git 错误
    if (error.message.includes('not a git repository')) {
      return new ReviewError(ErrorType.GIT_NOT_REPOSITORY, undefined, error);
    }

    // TypeScript 错误
    if (error.message.includes('tsc') || error.message.includes('TypeScript')) {
      return new ReviewError(ErrorType.TYPESCRIPT_ERROR, error.message, error);
    }

    // ESLint 错误
    if (error.message.includes('eslint') || error.message.includes('ESLint')) {
      return new ReviewError(ErrorType.ESLINT_ERROR, error.message, error);
    }

    // API 错误
    if (error.message.includes('API') || error.message.includes('Gemini')) {
      return new ReviewError(ErrorType.AI_API_ERROR, error.message, error);
    }

    // 配置错误
    if (error.message.includes('GEMINI_API_KEY') || error.message.includes('SMTP')) {
      return new ReviewError(ErrorType.CONFIG_ERROR, error.message, error);
    }
  }

  // 未知错误
  return new ReviewError(
    ErrorType.UNKNOWN_ERROR,
    error instanceof Error ? error.message : String(error),
    error instanceof Error ? error : undefined
  );
}
