/**
 * Git 分析器 - 获取代码变更信息
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { readFile, stat } from 'fs/promises';
import { join } from 'path';
import type { FileChange } from './types.js';
import { debugLog, loadConfig } from '../config.js';

const execAsync = promisify(exec);

/**
 * Git 分析器类
 */
export class GitAnalyzer {
  private readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * 获取变更文件列表
   * 包括 staged、unstaged 和 untracked 的 .ts 文件
   */
  async getChangedFiles(): Promise<FileChange[]> {
    debugLog('Git分析：开始获取变更文件列表');

    try {
      // 获取 staged 文件
      const stagedFiles = await this.getStagedFiles();
      debugLog(`Git分析：找到 ${stagedFiles.length} 个 staged 文件`);

      // 获取 unstaged 文件（已修改但未暂存）
      const unstagedFiles = await this.getUnstagedFiles();
      debugLog(`Git分析：找到 ${unstagedFiles.length} 个 unstaged 文件`);

      // 获取 untracked 文件（新文件）
      const untrackedFiles = await this.getUntrackedFiles();
      debugLog(`Git分析：找到 ${untrackedFiles.length} 个 untracked 文件`);

      // 合并并去重
      const allFiles = this.mergeFiles(stagedFiles, unstagedFiles, untrackedFiles);
      debugLog(`Git分析：总共 ${allFiles.length} 个变更文件`);

      // 为每个文件获取详细信息
      const filesWithDetails = await Promise.all(allFiles.map(file => this.getFileDetails(file)));

      return filesWithDetails;
    } catch (error) {
      debugLog('Git分析失败:', error);
      throw new Error(`Git分析失败: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 获取 staged 文件（git add 过的文件）
   */
  private async getStagedFiles(): Promise<string[]> {
    try {
      const { stdout } = await execAsync('git diff --cached --name-only --diff-filter=ACMR', {
        cwd: this.projectRoot,
      });

      return this.filterTypeScriptFiles(stdout);
    } catch (error) {
      // 如果没有 staged 文件，git diff 会返回空，不算错误
      debugLog('获取staged文件时出错（可能没有staged文件）:', error);
      return [];
    }
  }

  /**
   * 获取 unstaged 文件（已修改但未 git add）
   */
  private async getUnstagedFiles(): Promise<string[]> {
    try {
      const { stdout } = await execAsync('git diff --name-only --diff-filter=ACMR', {
        cwd: this.projectRoot,
      });

      return this.filterTypeScriptFiles(stdout);
    } catch (error) {
      debugLog('获取unstaged文件时出错:', error);
      return [];
    }
  }

  /**
   * 获取 untracked 文件（新文件，未被 git 追踪）
   */
  private async getUntrackedFiles(): Promise<string[]> {
    try {
      const { stdout } = await execAsync('git ls-files --others --exclude-standard', {
        cwd: this.projectRoot,
      });

      return this.filterTypeScriptFiles(stdout);
    } catch (error) {
      debugLog('获取untracked文件时出错:', error);
      return [];
    }
  }

  /**
   * 过滤出 TypeScript 文件
   */
  private filterTypeScriptFiles(gitOutput: string): string[] {
    if (!gitOutput.trim()) {
      return [];
    }

    const files = gitOutput
      .trim()
      .split('\n')
      .filter(file => file.endsWith('.ts') && !file.includes('node_modules'));

    return files;
  }

  /**
   * 合并文件列表并去重
   */
  private mergeFiles(staged: string[], unstaged: string[], untracked: string[] = []): string[] {
    const allFiles = [...new Set([...staged, ...unstaged, ...untracked])];
    return allFiles;
  }

  /**
   * 获取文件详细信息
   */
  private async getFileDetails(filePath: string): Promise<FileChange> {
    debugLog(`获取文件详情: ${filePath}`);

    const fileChange: FileChange = {
      path: filePath,
      changeType: await this.getChangeType(filePath),
    };

    // 检查文件大小
    const fullPath = join(this.projectRoot, filePath);
    try {
      const fileStat = await stat(fullPath);
      const config = loadConfig();

      if (fileStat.size > config.performance.maxFileSize) {
        const sizeMB = (fileStat.size / (1024 * 1024)).toFixed(2);
        debugLog(
          `文件过大，跳过 (${filePath}): ${sizeMB}MB > ${config.performance.maxFileSizeMB}MB`
        );
        fileChange.diff = `⚠️ 文件过大（${sizeMB}MB），已跳过详细分析`;
        fileChange.content = '';
        return fileChange;
      }
    } catch (error) {
      debugLog(`获取文件大小失败 (${filePath}):`, error);
      // 继续处理，可能是删除的文件
    }

    // 获取 diff 内容
    try {
      fileChange.diff = await this.getFileDiff(filePath);
    } catch (error) {
      debugLog(`获取diff失败 (${filePath}):`, error);
      fileChange.diff = '';
    }

    // 获取文件完整内容（如果文件存在）
    try {
      fileChange.content = await this.getFileContent(filePath);
    } catch (error) {
      debugLog(`读取文件内容失败 (${filePath}):`, error);
      fileChange.content = '';
    }

    return fileChange;
  }

  /**
   * 判断文件的变更类型
   */
  private async getChangeType(filePath: string): Promise<'A' | 'M' | 'D' | 'R'> {
    try {
      // 先检查 staged 状态
      const { stdout: stagedStatus } = await execAsync(
        `git diff --cached --name-status --diff-filter=ACMR "${filePath}"`,
        { cwd: this.projectRoot }
      );

      if (stagedStatus.trim()) {
        const statusChar = stagedStatus.trim().charAt(0) as 'A' | 'M' | 'D' | 'R';
        return statusChar;
      }

      // 再检查 unstaged 状态
      const { stdout: unstagedStatus } = await execAsync(
        `git diff --name-status --diff-filter=ACMR "${filePath}"`,
        { cwd: this.projectRoot }
      );

      if (unstagedStatus.trim()) {
        const statusChar = unstagedStatus.trim().charAt(0) as 'A' | 'M' | 'D' | 'R';
        return statusChar;
      }

      // 默认认为是修改
      return 'M';
    } catch (error) {
      debugLog(`获取变更类型失败 (${filePath}):`, error);
      return 'M';
    }
  }

  /**
   * 获取文件的 diff 内容
   */
  async getFileDiff(filePath: string): Promise<string> {
    try {
      // 尝试获取 staged diff
      const { stdout: stagedDiff } = await execAsync(`git diff --cached "${filePath}"`, {
        cwd: this.projectRoot,
      });

      if (stagedDiff.trim()) {
        return stagedDiff;
      }

      // 如果没有 staged diff，获取 unstaged diff
      const { stdout: unstagedDiff } = await execAsync(`git diff "${filePath}"`, {
        cwd: this.projectRoot,
      });

      return unstagedDiff;
    } catch (error) {
      debugLog(`获取diff失败 (${filePath}):`, error);
      return '';
    }
  }

  /**
   * 读取文件完整内容
   */
  async getFileContent(filePath: string): Promise<string> {
    const fullPath = join(this.projectRoot, filePath);
    const content = await readFile(fullPath, 'utf-8');
    return content;
  }

  /**
   * 检查是否在 Git 仓库中
   */
  async isGitRepository(): Promise<boolean> {
    try {
      await execAsync('git rev-parse --git-dir', { cwd: this.projectRoot });
      return true;
    } catch {
      return false;
    }
  }
}
