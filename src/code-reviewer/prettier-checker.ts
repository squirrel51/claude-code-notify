/**
 * Prettier 代码格式化检查器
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
 * Prettier 检查器类
 */
export class PrettierChecker {
  private readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * 执行 Prettier 代码格式化检查
   * @param files 要检查的文件列表
   */
  async check(files: string[]): Promise<ReviewResult> {
    const startTime = Date.now();
    debugLog('Prettier检查：开始代码格式化检查');

    if (files.length === 0) {
      debugLog('Prettier检查：没有文件需要检查');
      return {
        checker: 'Prettier',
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
      const allIssues: Issue[] = [];

      debugLog(`Prettier检查：检查 ${files.length} 个文件，分 ${fileChunks.length} 批处理`);

      // 对每批文件执行 Prettier 检查
      for (let i = 0; i < fileChunks.length; i++) {
        const chunk = fileChunks[i];
        debugLog(`Prettier检查：处理第 ${i + 1}/${fileChunks.length} 批（${chunk.length} 个文件）`);

        try {
          // Windows下使用cmd.exe执行npx，Unix下直接使用npx
          const command = process.platform === 'win32' ? 'C:\\Windows\\System32\\cmd.exe' : 'npx';
          const args =
            process.platform === 'win32'
              ? ['/c', 'npx', 'prettier', '--check', ...chunk]
              : ['prettier', '--check', ...chunk];

          await execFileAsync(command, args, {
            cwd: this.projectRoot,
            maxBuffer: 1024 * 1024 * 10, // 10MB buffer
          });
        } catch (batchError: unknown) {
          debugLog('Prettier检查：捕获到错误', batchError);

          // 类型守卫：检查是否是exec错误（有stdout/stderr属性）
          const hasOutput = (err: unknown): err is { stdout?: string; stderr?: string } => {
            return typeof err === 'object' && err !== null && ('stdout' in err || 'stderr' in err);
          };

          debugLog('Prettier检查：hasOutput =', hasOutput(batchError));

          if (hasOutput(batchError)) {
            debugLog('Prettier检查：stdout =', batchError.stdout);
            debugLog('Prettier检查：stderr =', batchError.stderr);

            const outputText = batchError.stderr || batchError.stdout || '';
            debugLog('Prettier检查：使用的输出文本 =', outputText);

            const batchIssues = this.parsePrettierOutput(outputText, chunk);
            allIssues.push(...batchIssues);
            debugLog(`Prettier检查：此批次发现 ${batchIssues.length} 个问题`);
          } else {
            // 真正的错误，抛出
            debugLog('Prettier检查：非预期的错误，重新抛出');
            throw batchError;
          }
        }
      }

      const duration = Date.now() - startTime;

      // 如果所有批次都成功（没有格式问题）
      if (allIssues.length === 0) {
        debugLog(`Prettier检查：完成，所有文件格式正确，耗时 ${duration}ms`);

        return {
          checker: 'Prettier',
          passed: true,
          errorCount: 0,
          warningCount: 0,
          issues: [],
          duration,
        };
      }

      // 有格式问题
      const errorCount = allIssues.length;

      debugLog(`Prettier检查：完成，发现 ${errorCount} 个格式问题，耗时 ${duration}ms`);

      return {
        checker: 'Prettier',
        passed: false,
        errorCount,
        warningCount: 0,
        issues: allIssues,
        duration,
      };
    } catch (error: unknown) {
      const duration = Date.now() - startTime;

      // 如果真的失败了（不是因为格式问题）
      debugLog('Prettier检查：执行失败', error);
      const errorMessage = error instanceof Error ? error.message : String(error);

      return {
        checker: 'Prettier',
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
   * 移除ANSI颜色代码
   * @param text 包含ANSI代码的文本
   * @returns 纯文本
   */
  private removeAnsiCodes(text: string): string {
    // 移除所有ANSI转义序列
    return text.replace(/\x1b\[[0-9;]*m/g, '');
  }

  /**
   * 解析 Prettier 输出
   */
  private parsePrettierOutput(output: string, files: string[]): Issue[] {
    const issues: Issue[] = [];

    // 移除ANSI颜色代码
    const cleanOutput = this.removeAnsiCodes(output);

    debugLog('Prettier原始输出:', output);
    debugLog('Prettier清理后输出:', cleanOutput);

    // Prettier 输出格式：每行一个文件名
    const lines = cleanOutput.split('\n');

    debugLog(`Prettier输出行数: ${lines.length}`);

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      debugLog(`处理行: "${trimmed}"`);

      // 检查是否是文件路径（Prettier输出格式：[warn] 文件路径）
      // 移除可能的 [warn] 前缀
      const filePathMatch = trimmed.match(/(?:\[warn\]\s+)?(.+\.(?:ts|js|tsx|jsx|json|md))/);

      if (filePathMatch) {
        const filePath = filePathMatch[1];
        debugLog(`提取的文件路径: "${filePath}"`);

        // 检查是否在文件列表中
        const matchedFile = files.find(f => {
          // 支持相对路径和绝对路径匹配
          const normalizedF = f.replace(/\\/g, '/');
          const normalizedFilePath = filePath.replace(/\\/g, '/');
          return (
            normalizedF === normalizedFilePath || normalizedF.endsWith('/' + normalizedFilePath)
          );
        });

        if (matchedFile) {
          debugLog(`匹配到文件: "${matchedFile}"`);
          issues.push({
            severity: 'warning',
            file: matchedFile,
            message: '代码格式不符合 Prettier 规范',
            rule: 'prettier/prettier',
            suggestion: `运行 'npx prettier --write "${matchedFile}"' 自动格式化`,
          });
        } else {
          debugLog(`未匹配到文件，可用文件列表:`, files);
        }
      }
    }

    debugLog(`Prettier解析结果: ${issues.length} 个问题`);

    return issues;
  }

  /**
   * 格式化 Prettier 检查结果为可读文本
   */
  formatResult(result: ReviewResult): string {
    if (result.passed && result.issues.length === 0) {
      return '✅ Prettier 代码格式化检查通过，无问题';
    }

    let output = `⚠️ Prettier 代码格式化检查发现问题：\n`;
    output += `  - 格式问题: ${result.errorCount} 个文件\n\n`;

    // 按文件分组
    const issuesByFile = this.groupIssuesByFile(result.issues);

    for (const [file, fileIssues] of Object.entries(issuesByFile)) {
      const fileName = file
        .replace(this.projectRoot + '\\', '')
        .replace(this.projectRoot + '/', '');
      output += `📄 ${fileName}\n`;

      for (const issue of fileIssues) {
        output += `  ⚠️ ${issue.message}\n`;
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
}
