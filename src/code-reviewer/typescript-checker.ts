/**
 * TypeScript 类型检查器
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import type { ReviewResult, Issue } from './types.js';
import { debugLog } from '../config.js';

const execAsync = promisify(exec);

/**
 * TypeScript 检查器类
 */
export class TypeScriptChecker {
  private readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * 执行 TypeScript 类型检查
   * @param _files 要检查的文件列表（当前实现检查整个项目）
   */
  async check(_files: string[]): Promise<ReviewResult> {
    const startTime = Date.now();
    debugLog('TypeScript检查：开始类型检查');

    try {
      // 运行 tsc --noEmit（只检查类型，不生成文件）
      await execAsync('npx tsc --noEmit --pretty false', {
        cwd: this.projectRoot,
      });

      // 没有错误
      const duration = Date.now() - startTime;
      debugLog(`TypeScript检查：完成，耗时 ${duration}ms，无错误`);

      return {
        checker: 'TypeScript',
        passed: true,
        errorCount: 0,
        warningCount: 0,
        issues: [],
        duration,
      };
    } catch (error: unknown) {
      // tsc 返回非零退出码表示有错误
      const duration = Date.now() - startTime;

      // 类型守卫：检查是否是exec错误（有stdout/stderr属性）
      const hasOutput = (err: unknown): err is { stdout?: string; stderr?: string } => {
        return typeof err === 'object' && err !== null && ('stdout' in err || 'stderr' in err);
      };

      const errorOutput = hasOutput(error) ? error.stdout || error.stderr || '' : '';
      const issues = this.parseTypeScriptErrors(errorOutput);

      debugLog(`TypeScript检查：发现 ${issues.length} 个问题，耗时 ${duration}ms`);

      const errorCount = issues.filter(i => i.severity === 'error').length;
      const warningCount = issues.filter(i => i.severity === 'warning').length;

      return {
        checker: 'TypeScript',
        passed: errorCount === 0,
        errorCount,
        warningCount,
        issues,
        rawOutput: errorOutput,
        duration,
      };
    }
  }

  /**
   * 解析 TypeScript 编译错误输出
   *
   * 格式示例：
   * src/config.ts(42,5): error TS2322: Type 'string' is not assignable to type 'number'.
   */
  private parseTypeScriptErrors(output: string): Issue[] {
    if (!output.trim()) {
      return [];
    }

    const issues: Issue[] = [];
    const lines = output.split('\n');

    // TypeScript 错误格式：文件名(行号,列号): error/warning TSXXXX: 错误信息
    const errorPattern = /^(.+?)\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):\s+(.+)$/;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      const match = trimmed.match(errorPattern);
      if (match) {
        const [, file, lineNum, colNum, severity, code, message] = match;

        issues.push({
          severity: severity === 'error' ? 'error' : 'warning',
          file: file.trim(),
          line: parseInt(lineNum, 10),
          column: parseInt(colNum, 10),
          message: message.trim(),
          rule: code,
        });
      }
    }

    return issues;
  }

  /**
   * 格式化 TypeScript 检查结果为可读文本
   */
  formatResult(result: ReviewResult): string {
    if (result.passed) {
      return '✅ TypeScript 类型检查通过，无错误';
    }

    let output = `⚠️ TypeScript 类型检查发现问题：\n`;
    output += `  - 错误: ${result.errorCount} 个\n`;
    output += `  - 警告: ${result.warningCount} 个\n\n`;

    // 按文件分组
    const issuesByFile = this.groupIssuesByFile(result.issues);

    for (const [file, fileIssues] of Object.entries(issuesByFile)) {
      output += `📄 ${file}\n`;

      for (const issue of fileIssues) {
        const icon = issue.severity === 'error' ? '❌' : '⚠️';
        output += `  ${icon} 第 ${issue.line} 行: ${issue.message}\n`;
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
