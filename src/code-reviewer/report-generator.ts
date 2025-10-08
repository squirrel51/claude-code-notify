/**
 * 代码审查报告生成器
 */

import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import type {
  ReviewReport,
  FileChange,
  ReviewResult,
  AIReviewResult,
  OutputOptions,
} from './types.js';
import { loadConfig, debugLog } from '../config.js';
import { sendEmail } from '../email-sender.js';

/**
 * 报告生成器类
 */
export class ReportGenerator {
  private readonly config: ReturnType<typeof loadConfig>;
  private readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.config = loadConfig();
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * 生成完整的审查报告
   * 注意：除了 files 参数外，所有检查器结果都是可选的
   * 如果某个检查器未运行或被禁用，可以不传对应的结果
   */
  generate(data: {
    files: FileChange[];
    typescript?: ReviewResult;
    eslint?: ReviewResult;
    prettier?: ReviewResult;
    customRules?: ReviewResult;
    ai?: AIReviewResult;
  }): ReviewReport {
    debugLog('报告生成：开始生成审查报告');

    const timestamp = new Date().toISOString();

    // 为缺失的检查器结果提供默认值
    const createEmptyResult = (checker: string): ReviewResult => ({
      checker,
      passed: true,
      errorCount: 0,
      warningCount: 0,
      issues: [],
      duration: 0,
    });

    const createEmptyAIResult = (): AIReviewResult => ({
      checker: 'AI Review',
      passed: true,
      errorCount: 0,
      warningCount: 0,
      issues: [],
      dimensions: {
        completeness: { score: 5, content: '', findings: [], suggestions: [] },
        standards: { score: 5, content: '', findings: [], suggestions: [] },
        bugs: { score: 5, content: '', findings: [], suggestions: [] },
        performance: { score: 5, content: '', findings: [], suggestions: [] },
        security: { score: 5, content: '', findings: [], suggestions: [] },
        compatibility: { score: 5, content: '', findings: [], suggestions: [] },
      },
      duration: 0,
    });

    const typescript = data.typescript || createEmptyResult('TypeScript');
    const eslint = data.eslint || createEmptyResult('ESLint');
    const prettier = data.prettier || createEmptyResult('Prettier');
    const customRules = data.customRules || createEmptyResult('Custom Rules');
    const ai = data.ai || createEmptyAIResult();

    // 计算总体统计
    const totalErrors =
      typescript.errorCount +
      eslint.errorCount +
      prettier.errorCount +
      customRules.errorCount +
      ai.errorCount;
    const totalWarnings =
      typescript.warningCount +
      eslint.warningCount +
      prettier.warningCount +
      customRules.warningCount +
      ai.warningCount;

    // 确定通过的检查器
    const passedChecks: string[] = [];
    const failedChecks: string[] = [];

    [typescript, eslint, prettier, customRules, ai].forEach(result => {
      if (result.passed) {
        passedChecks.push(result.checker);
      } else {
        failedChecks.push(result.checker);
      }
    });

    // 计算总体评级
    const overallRating = this.calculateOverallRating(totalErrors, totalWarnings, ai);

    const report: ReviewReport = {
      timestamp,
      files: data.files,
      summary: {
        totalFiles: data.files.length,
        totalErrors,
        totalWarnings,
        passedChecks,
        failedChecks,
      },
      results: {
        typescript,
        eslint,
        prettier,
        customRules,
        ai,
      },
      overallRating,
    };

    debugLog(`报告生成：完成，评级=${overallRating}`);

    return report;
  }

  /**
   * 格式化报告为 Markdown
   */
  formatMarkdown(report: ReviewReport): string {
    const date = new Date(report.timestamp);
    const dateStr = date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    let md = '';

    // 标题
    md += '# 🔍 代码审查报告\n\n';
    md += `**生成时间**: ${dateStr}\n\n`;
    md += `**总体评级**: ${this.getRatingEmoji(report.overallRating)} ${this.getRatingLabel(report.overallRating)}\n\n`;
    md += '---\n\n';

    // 审查概览
    md += '## 📊 审查概览\n\n';
    md += `- 📁 **变更文件**: ${report.summary.totalFiles} 个\n`;
    md += `- ❌ **错误**: ${report.summary.totalErrors} 个\n`;
    md += `- ⚠️ **警告**: ${report.summary.totalWarnings} 个\n`;
    md += `- ✅ **通过检查**: ${report.summary.passedChecks.join(', ') || '无'}\n`;
    md += `- ❌ **未通过检查**: ${report.summary.failedChecks.join(', ') || '无'}\n\n`;

    // 变更文件列表
    if (report.files.length > 0) {
      md += '### 📝 变更文件列表\n\n';
      report.files.forEach((file, index) => {
        const changeLabel = { A: '新增', M: '修改', D: '删除', R: '重命名' }[file.changeType];
        md += `${index + 1}. \`${file.path}\` - ${changeLabel}\n`;
      });
      md += '\n';
    }

    md += '---\n\n';

    // 详细分析
    md += '## 🎯 详细分析\n\n';

    // 1. 需求实现完整性 (AI)
    if (report.results.ai) {
      md += this.formatAIDimension('1️⃣ 需求实现完整性', report.results.ai.dimensions.completeness);
    }

    // 2. 代码规范检查 (ESLint + Prettier)
    if (report.results.eslint) {
      md += this.formatCheckerResult('2️⃣ 代码规范检查 (ESLint)', report.results.eslint);
      if (report.results.ai) {
        md += this.formatAIDimension('   AI 补充分析', report.results.ai.dimensions.standards);
      }
    }

    // 2.1 代码格式检查 (Prettier)
    if (report.results.prettier) {
      md += this.formatCheckerResult('2️⃣.1 代码格式检查 (Prettier)', report.results.prettier);
    }

    // 2.2 自定义规则检查
    if (report.results.customRules) {
      md += this.formatCheckerResult(
        '2️⃣.2 自定义规则检查 (Custom Rules)',
        report.results.customRules
      );
    }

    // 3. Bug分析 (TypeScript + AI)
    md += '### 3️⃣ Bug 分析\n\n';
    if (report.results.typescript) {
      md += this.formatCheckerResult('**TypeScript 类型检查**', report.results.typescript);
    }
    if (report.results.ai) {
      md += this.formatAIDimension('**AI Bug 分析**', report.results.ai.dimensions.bugs);
    }

    // 4. 性能瓶颈分析 (AI)
    if (report.results.ai) {
      md += this.formatAIDimension('4️⃣ 性能瓶颈分析', report.results.ai.dimensions.performance);
    }

    // 5. 安全漏洞检查 (AI)
    if (report.results.ai) {
      md += this.formatAIDimension('5️⃣ 安全漏洞检查', report.results.ai.dimensions.security);
    }

    // 6. 业务逻辑兼容性 (AI)
    if (report.results.ai) {
      md += this.formatAIDimension('6️⃣ 业务逻辑兼容性', report.results.ai.dimensions.compatibility);
    }

    md += '---\n\n';
    md += '*本报告由 Claude Code 代码审查系统自动生成*\n';

    return md;
  }

  /**
   * 格式化单个检查器结果
   */
  private formatCheckerResult(title: string, result: ReviewResult): string {
    let md = `### ${title}\n\n`;

    if (result.passed && result.issues.length === 0) {
      md += `✅ **状态**: 通过\n\n`;
      return md;
    }

    md += `${result.passed ? '⚠️' : '❌'} **状态**: ${result.passed ? '通过（有警告）' : '未通过'}\n`;
    md += `- 错误: ${result.errorCount} 个\n`;
    md += `- 警告: ${result.warningCount} 个\n\n`;

    if (result.issues.length > 0) {
      md += '**详细问题**:\n\n';

      // 按文件分组
      const issuesByFile = this.groupIssuesByFile(result.issues);

      for (const [file, issues] of Object.entries(issuesByFile)) {
        md += `📄 \`${file}\`\n\n`;

        issues.forEach(issue => {
          const icon = issue.severity === 'error' ? '❌' : '⚠️';
          md += `${icon} **第 ${issue.line || '?'} 行**: ${issue.message}\n`;
          if (issue.rule) {
            md += `  - 规则: \`${issue.rule}\`\n`;
          }
        });

        md += '\n';
      }
    }

    return md;
  }

  /**
   * 格式化 AI 维度分析
   */
  private formatAIDimension(
    title: string,
    dimension: AIReviewResult['dimensions'][keyof AIReviewResult['dimensions']]
  ): string {
    let md = `### ${title}\n\n`;

    const scoreEmoji = this.getScoreEmoji(dimension.score);
    md += `${scoreEmoji} **评分**: ${dimension.score}/5\n\n`;

    if (dimension.content) {
      md += `**分析**: ${dimension.content}\n\n`;
    }

    if (dimension.findings.length > 0) {
      md += '**关键发现**:\n';
      dimension.findings.forEach(finding => {
        md += `- ${finding}\n`;
      });
      md += '\n';
    }

    if (dimension.suggestions.length > 0) {
      md += '**建议**:\n';
      dimension.suggestions.forEach(suggestion => {
        md += `- ${suggestion}\n`;
      });
      md += '\n';
    }

    return md;
  }

  /**
   * 输出报告到各种渠道
   */
  async output(report: ReviewReport, options: OutputOptions): Promise<void> {
    debugLog('报告输出：开始输出报告', options);

    const markdown = this.formatMarkdown(report);

    // 终端输出
    if (options.console) {
      await this.outputToConsole(markdown, report);
    }

    // 文件保存
    if (options.file) {
      await this.saveToFile(markdown, report);
    }

    // 邮件发送
    if (options.email && this.config.review.sendEmail) {
      await this.sendEmail(markdown, report);
    }

    debugLog('报告输出：完成');
  }

  /**
   * 终端输出（彩色）
   */
  private async outputToConsole(markdown: string, _report: ReviewReport): Promise<void> {
    console.log('\n' + '='.repeat(80) + '\n');
    console.log(markdown);
    console.log('\n' + '='.repeat(80) + '\n');
  }

  /**
   * 格式化日期用于文件名
   * @param date 日期对象
   * @returns 格式化的日期字符串 (YYYY-MM-DD-HH-mm-ss)
   */
  private formatDateForFilename(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return `${year}-${month}-${day}-${hours}-${minutes}-${seconds}`;
  }

  /**
   * 保存报告到文件
   */
  private async saveToFile(markdown: string, report: ReviewReport): Promise<void> {
    const date = new Date(report.timestamp);
    const dateStr = this.formatDateForFilename(date);
    const fileName = `review-${dateStr}.md`;
    const filePath = join(this.projectRoot, '.claude', 'reviews', fileName);

    debugLog(`保存报告到文件: ${filePath}`);

    // 确保目录存在
    await mkdir(dirname(filePath), { recursive: true });

    // 写入文件
    await writeFile(filePath, markdown, 'utf-8');

    console.log(`\n✅ 报告已保存: ${filePath}\n`);
  }

  /**
   * 发送邮件报告
   */
  private async sendEmail(markdown: string, report: ReviewReport): Promise<void> {
    debugLog('发送邮件报告');

    const subject = `代码审查报告 - ${this.getRatingLabel(report.overallRating)} - ${new Date(report.timestamp).toLocaleString('zh-CN')}`;

    // 将 Markdown 转换为简单的 HTML
    const html = this.markdownToHtml(markdown);

    await sendEmail(subject, html);

    console.log('\n✅ 审查报告已发送到邮箱\n');
  }

  /**
   * 简单的 Markdown 到 HTML 转换
   * 注意：这是一个轻量级实现，仅支持邮件报告所需的基本 Markdown 语法
   * 如果需要完整的 Markdown 支持，建议使用专业库如 marked 或 markdown-it
   */
  private markdownToHtml(markdown: string): string {
    let html = markdown;

    // 1. 处理代码块（需要先处理，避免内容被后续规则影响）
    html = html.replace(/`(.*?)`/g, '<code>$1</code>');

    // 2. 处理标题（从高到低，避免误匹配）
    html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

    // 3. 处理粗体
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    // 4. 处理列表项
    html = html.replace(/^- (.*?)$/gm, '<li>$1</li>');

    // 5. 处理分隔线
    html = html.replace(/^---$/gm, '<hr/>');

    // 6. 处理换行（邮件中需要 <br/> 标签）
    html = html.replace(/\n/g, '<br/>');

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; padding: 20px; }
    h1 { color: #333; border-bottom: 2px solid #4CAF50; padding-bottom: 10px; }
    h2 { color: #444; margin-top: 30px; border-bottom: 1px solid #ddd; padding-bottom: 8px; }
    h3 { color: #555; margin-top: 20px; }
    code { background-color: #f4f4f4; padding: 2px 6px; border-radius: 3px; }
    li { margin: 5px 0; }
    hr { border: none; border-top: 1px solid #ddd; margin: 20px 0; }
  </style>
</head>
<body>
  ${html}
</body>
</html>
    `;
  }

  /**
   * 按文件分组问题
   */
  private groupIssuesByFile<T extends { file: string }>(issues: T[]): Record<string, T[]> {
    const grouped: Record<string, T[]> = {};

    for (const issue of issues) {
      if (!grouped[issue.file]) {
        grouped[issue.file] = [];
      }
      grouped[issue.file].push(issue);
    }

    return grouped;
  }

  /**
   * 计算总体评级
   */
  private calculateOverallRating(
    errors: number,
    warnings: number,
    aiResult: AIReviewResult
  ): ReviewReport['overallRating'] {
    // 基于错误数量
    if (errors > 10) return 'poor';
    if (errors > 5) return 'fair';

    // 基于 AI 平均分
    const aiScores = Object.values(aiResult.dimensions).map(d => d.score);
    const avgScore = aiScores.reduce((sum, s) => sum + s, 0) / aiScores.length;

    if (avgScore >= 4.5 && errors === 0 && warnings <= 3) return 'excellent';
    if (avgScore >= 3.5 && errors <= 2) return 'good';
    if (avgScore >= 2.5) return 'fair';

    return 'poor';
  }

  /**
   * 获取评级 Emoji
   */
  private getRatingEmoji(rating: ReviewReport['overallRating']): string {
    const emojis = {
      excellent: '🌟',
      good: '✅',
      fair: '⚠️',
      poor: '❌',
    };
    return emojis[rating];
  }

  /**
   * 获取评级标签
   */
  private getRatingLabel(rating: ReviewReport['overallRating']): string {
    const labels = {
      excellent: '优秀',
      good: '良好',
      fair: '一般',
      poor: '需改进',
    };
    return labels[rating];
  }

  /**
   * 获取评分 Emoji
   */
  private getScoreEmoji(score: number): string {
    if (score >= 4.5) return '🌟';
    if (score >= 3.5) return '✅';
    if (score >= 2.5) return '⚠️';
    return '❌';
  }
}
