/**
 * 代码审查系统 - 核心类型定义
 */

/**
 * 文件变更信息
 */
export interface FileChange {
  /** 文件路径 */
  path: string;
  /** 变更类型：A=新增, M=修改, D=删除, R=重命名 */
  changeType: 'A' | 'M' | 'D' | 'R';
  /** diff 内容 */
  diff?: string;
  /** 文件完整内容 */
  content?: string;
}

/**
 * 单个检查器的结果
 */
export interface ReviewResult {
  /** 检查器名称 */
  checker: string;
  /** 是否通过检查 */
  passed: boolean;
  /** 错误/警告数量 */
  errorCount: number;
  warningCount: number;
  /** 详细问题列表 */
  issues: Issue[];
  /** 原始输出（可选） */
  rawOutput?: string;
  /** 执行时间（毫秒） */
  duration?: number;
}

/**
 * 单个问题/警告
 */
export interface Issue {
  /** 问题级别 */
  severity: 'error' | 'warning' | 'info';
  /** 文件路径 */
  file: string;
  /** 行号 */
  line?: number;
  /** 列号 */
  column?: number;
  /** 问题描述 */
  message: string;
  /** 规则名称（ESLint/TypeScript） */
  rule?: string;
  /** 建议修复 */
  suggestion?: string;
}

/**
 * AI 审查结果（6大维度）
 */
export interface AIReviewResult extends ReviewResult {
  /** 6大维度的分析结果 */
  dimensions: {
    /** 1. 需求实现完整性 */
    completeness: DimensionAnalysis;
    /** 2. 代码规范检查 */
    standards: DimensionAnalysis;
    /** 3. Bug分析 */
    bugs: DimensionAnalysis;
    /** 4. 性能瓶颈分析 */
    performance: DimensionAnalysis;
    /** 5. 安全漏洞检查 */
    security: DimensionAnalysis;
    /** 6. 业务逻辑兼容性 */
    compatibility: DimensionAnalysis;
  };
}

/**
 * 单个维度的分析结果
 */
export interface DimensionAnalysis {
  /** 评分：1-5分 */
  score: number;
  /** 分析内容 */
  content: string;
  /** 关键发现 */
  findings: string[];
  /** 建议 */
  suggestions: string[];
}

/**
 * 完整的代码审查报告
 */
export interface ReviewReport {
  /** 生成时间戳 */
  timestamp: string;
  /** 审查的文件列表 */
  files: FileChange[];
  /** 审查概览 */
  summary: {
    totalFiles: number;
    totalErrors: number;
    totalWarnings: number;
    passedChecks: string[];
    failedChecks: string[];
  };
  /** 各检查器的详细结果 */
  results: {
    git?: ReviewResult;
    typescript?: ReviewResult;
    eslint?: ReviewResult;
    prettier?: ReviewResult;
    customRules?: ReviewResult;
    ai?: AIReviewResult;
  };
  /** 总体评级：excellent, good, fair, poor */
  overallRating: 'excellent' | 'good' | 'fair' | 'poor';
}

/**
 * 检查器配置选项
 */
export interface CheckerOptions {
  /** 是否启用 */
  enabled: boolean;
  /** 超时时间（毫秒） */
  timeout?: number;
  /** 额外参数 */
  args?: string[];
}

/**
 * 审查配置
 */
export interface ReviewConfig {
  /** 是否启用代码审查 */
  enabled: boolean;
  /** 是否自动触发（Stop Hook） */
  autoTrigger: boolean;
  /** 是否保存报告文件 */
  saveReport: boolean;
  /** 是否发送邮件 */
  sendEmail: boolean;
  /** 最小变更文件数（小于此值跳过审查） */
  minChanges: number;
  /** 检查器配置 */
  checkers: {
    git: CheckerOptions;
    typescript: CheckerOptions;
    eslint: CheckerOptions;
    prettier: CheckerOptions;
    customRules: CheckerOptions;
    ai: CheckerOptions;
  };
}

/**
 * 输出选项
 */
export interface OutputOptions {
  /** 终端输出 */
  console: boolean;
  /** 文件输出 */
  file: boolean;
  /** 邮件输出 */
  email: boolean;
}

/**
 * 审查选项（运行时传入）
 */
export interface ReviewOptions {
  /** 强制执行（忽略 minChanges 限制） */
  force?: boolean;
  /** 指定要审查的文件（覆盖 git diff） */
  files?: string[];
  /** 输出选项（覆盖配置） */
  output?: Partial<OutputOptions>;
}
