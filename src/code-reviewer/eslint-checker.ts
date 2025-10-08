/**
 * ESLint 代码规范检查器
 */

import { execFile } from 'child_process';
import { promisify } from 'util';
import type { ReviewResult, Issue } from './types.js';
import { debugLog } from '../config.js';

const execFileAsync = promisify(execFile);

/**
 * 将数组分批处理，避免命令行参数过长
 * @param array 要分批的数组
 * @param chunkSize 每批的大小
 */
function chunkArray<T>(array: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * ESLint 检查结果接口（来自 eslint --format json）
 */
interface ESLintResult {
  filePath: string;
  messages: Array<{
    ruleId: string | null;
    severity: 1 | 2; // 1=warning, 2=error
    message: string;
    line: number;
    column: number;
    nodeType?: string;
    endLine?: number;
    endColumn?: number;
  }>;
  errorCount: number;
  warningCount: number;
  fixableErrorCount: number;
  fixableWarningCount: number;
}

/**
 * ESLint 检查器类
 */
export class ESLintChecker {
  private readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * 执行 ESLint 代码规范检查
   * @param files 要检查的文件列表
   */
  async check(files: string[]): Promise<ReviewResult> {
    const startTime = Date.now();
    debugLog('ESLint检查：开始代码规范检查');

    if (files.length === 0) {
      debugLog('ESLint检查：没有文件需要检查');
      return {
        checker: 'ESLint',
        passed: true,
        errorCount: 0,
        warningCount: 0,
        issues: [],
        duration: Date.now() - startTime,
      };
    }

    try {
      // 分批处理文件，避免命令行参数过长
      // 每批最多50个文件（保守估计，避免超过系统限制）
      const BATCH_SIZE = 50;
      const fileChunks = chunkArray(files, BATCH_SIZE);
      const allResults: ESLintResult[] = [];

      debugLog(`ESLint检查：检查 ${files.length} 个文件，分 ${fileChunks.length} 批处理`);

      // 对每批文件执行 ESLint 检查
      for (let i = 0; i < fileChunks.length; i++) {
        const chunk = fileChunks[i];
        debugLog(`ESLint检查：处理第 ${i + 1}/${fileChunks.length} 批（${chunk.length} 个文件）`);

        // Windows下使用cmd.exe执行npx，Unix下直接使用npx
        const command = process.platform === 'win32' ? 'C:\\Windows\\System32\\cmd.exe' : 'npx';
        const args =
          process.platform === 'win32'
            ? ['/c', 'npx', 'eslint', ...chunk, '--format', 'json']
            : ['eslint', ...chunk, '--format', 'json'];

        const { stdout } = await execFileAsync(command, args, {
          cwd: this.projectRoot,
          maxBuffer: 1024 * 1024 * 10, // 10MB buffer
        });

        // 解析并合并结果
        const batchResults: ESLintResult[] = JSON.parse(stdout);
        allResults.push(...batchResults);
      }

      const duration = Date.now() - startTime;

      // 解析所有结果
      const issues = this.parseESLintResults(allResults);

      const errorCount = issues.filter(i => i.severity === 'error').length;
      const warningCount = issues.filter(i => i.severity === 'warning').length;

      debugLog(
        `ESLint检查：完成，发现 ${errorCount} 个错误，${warningCount} 个警告，耗时 ${duration}ms`
      );

      return {
        checker: 'ESLint',
        passed: errorCount === 0,
        errorCount,
        warningCount,
        issues,
        duration,
      };
    } catch (error: unknown) {
      const duration = Date.now() - startTime;

      // 类型守卫：检查是否是exec错误（有stdout属性）
      const hasStdout = (err: unknown): err is { stdout: string } => {
        return (
          typeof err === 'object' &&
          err !== null &&
          'stdout' in err &&
          typeof (err as { stdout: unknown }).stdout === 'string'
        );
      };

      // ESLint 发现问题时会返回非零退出码，但仍会输出 JSON
      if (hasStdout(error)) {
        try {
          const results: ESLintResult[] = JSON.parse(error.stdout);
          const issues = this.parseESLintResults(results);

          const errorCount = issues.filter(i => i.severity === 'error').length;
          const warningCount = issues.filter(i => i.severity === 'warning').length;

          debugLog(`ESLint检查：完成（有问题），发现 ${errorCount} 个错误，${warningCount} 个警告`);

          return {
            checker: 'ESLint',
            passed: errorCount === 0,
            errorCount,
            warningCount,
            issues,
            duration,
          };
        } catch (parseError) {
          debugLog('ESLint检查：解析输出失败', parseError);
        }
      }

      // 如果真的失败了（不是因为有lint问题）
      debugLog('ESLint检查：执行失败', error);
      const errorMessage = error instanceof Error ? error.message : String(error);

      return {
        checker: 'ESLint',
        passed: false,
        errorCount: 0,
        warningCount: 0,
        issues: [],
        rawOutput: errorMessage,
        duration,
      };
    }
  }

  /**
   * 解析 ESLint JSON 结果
   */
  private parseESLintResults(results: ESLintResult[]): Issue[] {
    const issues: Issue[] = [];

    for (const result of results) {
      for (const message of result.messages) {
        issues.push({
          severity: message.severity === 2 ? 'error' : 'warning',
          file: result.filePath,
          line: message.line,
          column: message.column,
          message: message.message,
          rule: message.ruleId || undefined,
        });
      }
    }

    return issues;
  }

  /**
   * 格式化 ESLint 检查结果为可读文本
   */
  formatResult(result: ReviewResult): string {
    if (result.passed && result.issues.length === 0) {
      return '✅ ESLint 代码规范检查通过，无问题';
    }

    let output = `📋 ESLint 代码规范检查结果：\n`;
    output += `  - 错误: ${result.errorCount} 个\n`;
    output += `  - 警告: ${result.warningCount} 个\n\n`;

    // 按文件分组
    const issuesByFile = this.groupIssuesByFile(result.issues);

    for (const [file, fileIssues] of Object.entries(issuesByFile)) {
      const fileName = file
        .replace(this.projectRoot + '\\', '')
        .replace(this.projectRoot + '/', '');
      output += `📄 ${fileName}\n`;

      for (const issue of fileIssues) {
        const icon = issue.severity === 'error' ? '❌' : '⚠️';
        output += `  ${icon} 第 ${issue.line}:${issue.column} 行: ${issue.message}\n`;
        if (issue.rule) {
          output += `     规则: ${issue.rule}\n`;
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
}
