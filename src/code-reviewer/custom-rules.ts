/**
 * 自定义审查规则系统
 */

import { readFile } from 'fs/promises';
import { join } from 'path';
import { minimatch } from 'minimatch';
import type { ReviewResult, Issue } from './types.js';
import { debugLog } from '../config.js';

/**
 * 测试文件glob模式列表
 * 使用严格的glob模式匹配，避免误判业务文件
 */
const TEST_FILE_PATTERNS = [
  '.test-temp/**', // 临时测试目录
  '.test-cases/**', // 测试用例目录
  'tests/**', // 标准tests目录
  'test/**', // 标准test目录
  '**/__tests__/**', // Jest风格测试目录
  '**/__mocks__/**', // Mock文件目录
  '*.test.ts', // .test.ts结尾的测试文件
  '*.test.js', // .test.js结尾的测试文件
  '*.spec.ts', // .spec.ts结尾的测试文件
  '*.spec.js', // .spec.js结尾的测试文件
  'test-*.ts', // test-开头的测试文件（仅在文件名开头）
  'test-*.js', // test-开头的测试文件（仅在文件名开头）
];

/**
 * 检查文件是否为测试文件
 * 使用 minimatch 进行精确的 glob 模式匹配，避免字符串包含判断的误判
 *
 * @param filePath 文件路径
 * @returns 如果是测试文件返回true，否则返回false
 *
 * @example
 * isTestFile('tests/unit.ts')           // true
 * isTestFile('src/contest-manager.ts')  // false (不会因为包含test而误判)
 * isTestFile('src/attest-validator.ts') // false (不会因为包含test而误判)
 */
function isTestFile(filePath: string): boolean {
  // 统一路径分隔符为正斜杠（跨平台兼容）
  const normalizedPath = filePath.replace(/\\/g, '/');

  // 使用 glob 模式进行精确匹配
  return TEST_FILE_PATTERNS.some(pattern =>
    minimatch(normalizedPath, pattern, { matchBase: true })
  );
}

/**
 * 正则表达式安全验证
 * 检测可能导致 ReDoS 的危险模式
 */
function isSafeRegex(pattern: string): { safe: boolean; reason?: string } {
  // 1. 检测嵌套量词 - 如 (a+)+ 或 (a*)*
  if (/\([^)]*[+*]\)[+*]/.test(pattern)) {
    return { safe: false, reason: '检测到嵌套量词，可能导致 ReDoS 攻击' };
  }

  // 2. 检测重叠的交替分支 - 如 (a|a)+ 或 (a|ab)+
  if (/\([^)]*\|[^)]*\)[+*]/.test(pattern)) {
    return { safe: false, reason: '检测到可能重叠的交替分支，存在 ReDoS 风险' };
  }

  // 3. 检测多个连续量词 - 如 a++, a**, a+*
  if (/[+*]{2,}/.test(pattern)) {
    return { safe: false, reason: '检测到多个连续量词，语法错误或 ReDoS 风险' };
  }

  // 4. 检测过长的正则表达式（超过 500 字符可能过于复杂）
  if (pattern.length > 500) {
    return { safe: false, reason: '正则表达式过长（超过 500 字符），可能存在性能问题' };
  }

  // 5. 检测过多的分组（超过 20 个可能导致性能问题）
  const groupCount = (pattern.match(/\(/g) || []).length;
  if (groupCount > 20) {
    return { safe: false, reason: `正则表达式包含过多分组（${groupCount} 个），可能导致性能问题` };
  }

  return { safe: true };
}

/**
 * 安全的正则表达式匹配
 * 通过限制文本长度防止 ReDoS 攻击
 * @param regex 正则表达式
 * @param text 要匹配的文本
 * @param maxLength 最大文本长度，默认 10000 字符
 * @returns 匹配结果，文本过长或出错返回 false
 */
function safeRegexTest(regex: RegExp, text: string, maxLength: number = 10000): boolean {
  try {
    // 限制文本长度，防止对过长文本进行正则匹配
    if (text.length > maxLength) {
      debugLog(`文本过长（${text.length} 字符），跳过正则匹配以防止 ReDoS`);
      return false;
    }

    // 执行正则匹配
    return regex.test(text);
  } catch (error) {
    debugLog('正则表达式匹配出错:', error);
    return false;
  }
}

/**
 * 自定义规则定义
 */
export interface CustomRule {
  /** 规则 ID */
  id: string;
  /** 规则名称 */
  name: string;
  /** 规则描述 */
  description: string;
  /** 匹配模式（正则表达式） */
  pattern: string;
  /** 问题级别 */
  severity: 'error' | 'warning' | 'info';
  /** 错误消息 */
  message: string;
  /** 文件匹配模式（可选，只检查匹配的文件） */
  filePattern?: string;
  /** 文件排除模式（可选，跳过匹配的文件） */
  excludeFilePattern?: string;
  /** 建议修复方案（可选） */
  suggestion?: string;
}

/**
 * 默认规则集
 */
const DEFAULT_RULES: CustomRule[] = [
  {
    id: 'no-console-log',
    name: '禁止 console.log',
    description: '生产代码中不应使用 console.log，请使用日志系统',
    pattern: 'console\\.log\\s*\\(',
    severity: 'warning',
    message: '不建议使用 console.log，请使用日志系统',
    suggestion: '使用 debugLog() 或移除此调试语句',
    // 排除 CLI 工具的用户输出文件（这些文件中的 console.log 是合理的）
    excludeFilePattern: 'src/code-reviewer/(index|report-generator|web-ui)\\.ts$',
  },
  {
    id: 'no-any-type',
    name: '禁止 any 类型',
    description: 'TypeScript 代码中应避免使用 any 类型',
    pattern: ':\\s*any\\b',
    severity: 'warning',
    message: '避免使用 any 类型，应使用具体类型或 unknown',
    filePattern: '\\.ts$',
    suggestion: '使用具体类型或 unknown 替代 any',
  },
  {
    id: 'require-file-header',
    name: '要求文件头注释',
    description: '所有源文件应包含文件头注释',
    pattern: '^/\\*\\*[\\s\\S]*?\\*/',
    severity: 'info',
    message: '建议添加文件头注释，说明文件用途',
    filePattern: '\\.(ts|js)$',
    suggestion: '在文件开头添加 /** ... */ 格式的注释',
  },
  {
    id: 'no-todo-fixme',
    name: '检查 TODO/FIXME',
    description: '提醒存在未完成的 TODO 或 FIXME 标记',
    pattern: '(TODO|FIXME):',
    severity: 'info',
    message: '发现未完成的 TODO/FIXME 标记',
    suggestion: '完成或移除 TODO/FIXME 标记',
  },
];

/**
 * 自定义规则检查器类
 */
export class CustomRulesChecker {
  private readonly projectRoot: string;
  private readonly rules: CustomRule[];

  constructor(projectRoot?: string, customRules?: CustomRule[]) {
    this.projectRoot = projectRoot || process.cwd();
    const rulesToValidate = customRules || DEFAULT_RULES;

    // 验证所有规则的正则表达式安全性
    this.rules = this.validateRules(rulesToValidate);

    debugLog(`自定义规则检查器：已加载 ${this.rules.length} 条规则`);
  }

  /**
   * 验证规则的安全性
   * 过滤掉包含危险正则表达式的规则
   */
  private validateRules(rules: CustomRule[]): CustomRule[] {
    const validRules: CustomRule[] = [];

    for (const rule of rules) {
      let isValid = true;

      // 验证主匹配模式
      const patternCheck = isSafeRegex(rule.pattern);
      if (!patternCheck.safe) {
        debugLog(`警告: 规则 "${rule.id}" 的 pattern 不安全: ${patternCheck.reason}`);
        debugLog(`  模式: ${rule.pattern}`);
        isValid = false;
      }

      // 验证文件模式（如果有）
      if (rule.filePattern) {
        const filePatternCheck = isSafeRegex(rule.filePattern);
        if (!filePatternCheck.safe) {
          debugLog(`警告: 规则 "${rule.id}" 的 filePattern 不安全: ${filePatternCheck.reason}`);
          debugLog(`  模式: ${rule.filePattern}`);
          isValid = false;
        }
      }

      // 测试正则表达式是否能正确编译
      if (isValid) {
        try {
          new RegExp(rule.pattern);
          if (rule.filePattern) {
            new RegExp(rule.filePattern);
          }
        } catch (error) {
          debugLog(`警告: 规则 "${rule.id}" 的正则表达式编译失败:`, error);
          isValid = false;
        }
      }

      if (isValid) {
        validRules.push(rule);
      } else {
        debugLog(`规则 "${rule.id}" 被跳过，因为包含不安全的正则表达式`);
      }
    }

    return validRules;
  }

  /**
   * 执行自定义规则检查
   * @param files 要检查的文件列表
   */
  async check(files: string[]): Promise<ReviewResult> {
    const startTime = Date.now();
    debugLog('自定义规则检查：开始检查');

    if (files.length === 0) {
      debugLog('自定义规则检查：没有文件需要检查');
      return {
        checker: 'Custom Rules',
        passed: true,
        errorCount: 0,
        warningCount: 0,
        issues: [],
        duration: Date.now() - startTime,
      };
    }

    const allIssues: Issue[] = [];
    let errorCount = 0;
    let warningCount = 0;

    // 对每个文件应用所有规则
    for (const file of files) {
      // ✅ P1-1 修复：使用 glob 模式精确匹配测试文件，避免误判业务文件
      if (isTestFile(file)) {
        debugLog(`自定义规则检查：跳过测试文件 ${file}`);
        continue;
      }

      const issues = await this.checkFile(file);
      allIssues.push(...issues);

      // 统计错误和警告
      for (const issue of issues) {
        if (issue.severity === 'error') errorCount++;
        else if (issue.severity === 'warning') warningCount++;
      }
    }

    const duration = Date.now() - startTime;
    const passed = errorCount === 0;

    debugLog(
      `自定义规则检查：完成，发现 ${errorCount} 个错误，${warningCount} 个警告，耗时 ${duration}ms`
    );

    return {
      checker: 'Custom Rules',
      passed,
      errorCount,
      warningCount,
      issues: allIssues,
      duration,
    };
  }

  /**
   * 检查单个文件
   */
  private async checkFile(filePath: string): Promise<Issue[]> {
    const issues: Issue[] = [];

    try {
      const fullPath = join(this.projectRoot, filePath);
      const content = await readFile(fullPath, 'utf-8');
      const lines = content.split('\n');

      // 应用所有匹配的规则
      for (const rule of this.rules) {
        // 检查文件是否匹配规则的文件模式
        if (rule.filePattern) {
          const fileRegex = new RegExp(rule.filePattern);
          // 使用安全的正则匹配
          if (!safeRegexTest(fileRegex, filePath, 1000)) {
            continue;
          }
        }

        // 检查文件是否匹配排除模式
        if (rule.excludeFilePattern) {
          const excludeRegex = new RegExp(rule.excludeFilePattern);
          // 如果匹配排除模式，跳过此规则
          if (safeRegexTest(excludeRegex, filePath, 1000)) {
            continue;
          }
        }

        const regex = new RegExp(rule.pattern, 'gm');

        // 特殊处理：文件头注释检查
        if (rule.id === 'require-file-header') {
          // 只检查文件开头的前1000个字符，避免长文件误报
          const headerContent = content.slice(0, 1000);
          if (!safeRegexTest(regex, headerContent, 1000)) {
            issues.push({
              severity: rule.severity,
              file: filePath,
              line: 1,
              message: rule.message,
              rule: rule.id,
              suggestion: rule.suggestion,
            });
          }
          continue;
        }

        // 逐行检查
        lines.forEach((line, index) => {
          regex.lastIndex = 0; // 重置正则表达式
          // 使用安全的正则匹配，单行文本长度限制 2000 字符
          if (safeRegexTest(regex, line, 2000)) {
            issues.push({
              severity: rule.severity,
              file: filePath,
              line: index + 1,
              message: rule.message,
              rule: rule.id,
              suggestion: rule.suggestion,
            });
          }
        });
      }
    } catch (error: unknown) {
      // ===== P1-2 修复：改进错误处理，区分文件不存在和其他错误 =====

      // 类型守卫：检查是否是 NodeJS 错误对象
      const isNodeError = (err: unknown): err is NodeJS.ErrnoException => {
        return err instanceof Error && 'code' in err;
      };

      // 检查是否是文件不存在错误
      if (isNodeError(error) && error.code === 'ENOENT') {
        debugLog(`文件不存在，跳过检查: ${filePath}`);
      }
      // 检查是否是权限错误
      else if (isNodeError(error) && (error.code === 'EACCES' || error.code === 'EPERM')) {
        debugLog(`无权限读取文件: ${filePath}`, error);
        issues.push({
          severity: 'warning',
          file: filePath,
          line: 1,
          message: `无法读取文件：权限不足 (${error.code})`,
          rule: 'file-access-error',
        });
      }
      // 其他读取错误
      else {
        debugLog(`读取文件失败 (${filePath}):`, error);
        const errorMessage = error instanceof Error ? error.message : '未知错误';
        issues.push({
          severity: 'warning',
          file: filePath,
          line: 1,
          message: `无法读取文件：${errorMessage}`,
          rule: 'file-read-error',
        });
      }
    }

    return issues;
  }

  /**
   * 格式化检查结果为可读文本
   */
  formatResult(result: ReviewResult): string {
    if (result.passed && result.issues.length === 0) {
      return '✅ 自定义规则检查通过，无问题';
    }

    let output = `📋 自定义规则检查发现问题：\n`;
    output += `  - 错误: ${result.errorCount} 个\n`;
    output += `  - 警告: ${result.warningCount} 个\n`;
    output += `  - 信息: ${result.issues.filter(i => i.severity === 'info').length} 个\n\n`;

    // 按文件分组
    const issuesByFile = this.groupIssuesByFile(result.issues);

    for (const [file, fileIssues] of Object.entries(issuesByFile)) {
      const fileName = file
        .replace(this.projectRoot + '\\', '')
        .replace(this.projectRoot + '/', '');
      output += `📄 ${fileName}\n`;

      for (const issue of fileIssues) {
        const icon = issue.severity === 'error' ? '❌' : issue.severity === 'warning' ? '⚠️' : 'ℹ️';
        output += `  ${icon} 第 ${issue.line} 行: ${issue.message}\n`;
        if (issue.rule) {
          output += `     规则: ${issue.rule}\n`;
        }
        if (issue.suggestion) {
          output += `     💡 建议: ${issue.suggestion}\n`;
        }
      }

      output += '\n';
    }

    return output;
  }

  /**
   * 按文件分组问题
   */
  private groupIssuesByFile(issues: Issue[]): Record<string, Issue[]> {
    const grouped: Record<string, Issue[]> = {};

    for (const issue of issues) {
      if (!grouped[issue.file]) {
        grouped[issue.file] = [];
      }
      grouped[issue.file].push(issue);
    }

    return grouped;
  }

  /**
   * 从 JSON 文件加载自定义规则
   */
  static async loadRulesFromFile(filePath: string): Promise<CustomRule[]> {
    try {
      const content = await readFile(filePath, 'utf-8');
      const rules = JSON.parse(content) as CustomRule[];
      debugLog(`加载自定义规则成功: ${rules.length} 条规则`);
      return rules;
    } catch (error) {
      debugLog('加载自定义规则失败，使用默认规则:', error);
      return DEFAULT_RULES;
    }
  }
}
