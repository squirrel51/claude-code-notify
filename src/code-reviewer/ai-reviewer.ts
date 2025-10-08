/**
 * AI 智能审查器 - 使用 DeepSeek API 进行 6 大维度代码审查
 */

import OpenAI from 'openai';
import type { FileChange, AIReviewResult, DimensionAnalysis } from './types.js';
import { loadConfig, debugLog } from '../config.js';

/**
 * AI 审查器类
 */
export class AIReviewer {
  private readonly ai: OpenAI;
  private readonly config: ReturnType<typeof loadConfig>;

  constructor() {
    this.config = loadConfig();
    this.ai = new OpenAI({
      baseURL: this.config.deepseekApiBaseUrl,
      apiKey: this.config.deepseekApiKey,
    });
  }

  /**
   * 执行 AI 智能审查
   * @param files 变更文件列表（包含 diff 和内容）
   */
  async review(files: FileChange[]): Promise<AIReviewResult> {
    const startTime = Date.now();
    debugLog('AI审查：开始智能代码审查');

    if (files.length === 0) {
      debugLog('AI审查：没有文件需要审查');
      return this.getEmptyResult(Date.now() - startTime);
    }

    try {
      // 构建审查提示词
      const prompt = this.buildReviewPrompt(files);

      // 调用 DeepSeek API
      debugLog('AI审查：调用 DeepSeek API...');
      const response = await this.ai.chat.completions.create({
        model: this.config.deepseekModel,
        messages: [
          {
            role: 'system',
            content: '你是一位资深的代码审查专家，擅长进行全面细致的代码审查，能够从多个维度发现问题并提供建设性建议。',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        max_tokens: 4000,
        temperature: 0.3,
      });

      const analysisText = response.choices[0]?.message?.content || '';
      const duration = Date.now() - startTime;

      if (!analysisText) {
        throw new Error('AI 返回的内容为空');
      }

      debugLog(`AI审查：完成，耗时 ${duration}ms`);

      // 解析 AI 返回的分析结果
      const dimensions = this.parseAIResponse(analysisText);

      // 构建结果
      const result: AIReviewResult = {
        checker: 'AI Review',
        passed: this.isReviewPassed(dimensions),
        errorCount: this.countIssues(dimensions, 'error'),
        warningCount: this.countIssues(dimensions, 'warning'),
        issues: this.extractIssues(dimensions, files),
        dimensions,
        rawOutput: analysisText,
        duration,
      };

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      debugLog('AI审查失败:', error);

      // 降级：返回基础审查结果
      return this.getFallbackResult(error, duration);
    }
  }

  /**
   * 构建审查提示词
   */
  private buildReviewPrompt(files: FileChange[]): string {
    // 构建文件变更摘要
    const filesSummary = files
      .map((file, index) => {
        const changeTypeLabel = {
          A: '新增',
          M: '修改',
          D: '删除',
          R: '重命名',
        }[file.changeType];

        let summary = `### 文件 ${index + 1}: ${file.path} (${changeTypeLabel})\n\n`;

        // 添加 diff（限制长度）
        if (file.diff && file.diff.length > 0) {
          const truncatedDiff =
            file.diff.length > 3000
              ? file.diff.substring(0, 3000) + '\n... (diff 过长，已截断)'
              : file.diff;
          summary += '**变更内容 (diff):**\n```diff\n' + truncatedDiff + '\n```\n\n';
        }

        return summary;
      })
      .join('\n---\n\n');

    const prompt = `你是一位资深的代码审查专家，请对以下 TypeScript 代码变更进行全面细致的审查。

## 📊 变更概览
- 变更文件数: ${files.length}
- 变更类型: ${files.map(f => `${f.path} (${f.changeType})`).join(', ')}

## 📝 详细变更

${filesSummary}

## 🎯 审查要求

请严格按照以下 **6 大维度** 进行审查，每个维度都要给出评分（1-5分）、详细分析、关键发现和具体建议。

### 1️⃣ 需求实现完整性
- 评估：代码是否完整实现了预期功能？
- 关注：功能完整性、边界条件处理、错误处理
- 评分标准：5分=完美实现，3分=基本实现但有缺陷，1分=严重不完整

### 2️⃣ 代码规范检查
- 评估：是否符合 TypeScript/JavaScript 最佳实践？
- 关注：命名规范、代码风格、注释质量、模块化设计
- 评分标准：5分=完全符合规范，3分=有轻微问题，1分=严重违反规范

### 3️⃣ Bug 分析
- 评估：是否存在潜在错误、逻辑漏洞、边界条件未处理？
- 关注：空指针、类型错误、异步处理、异常捕获
- 评分标准：5分=无明显bug，3分=有轻微bug风险，1分=存在严重bug

### 4️⃣ 性能瓶颈分析
- 评估：是否存在性能问题或可优化点？
- 关注：算法复杂度、内存泄漏、重复计算、大数据处理
- 评分标准：5分=性能优秀，3分=有优化空间，1分=存在性能瓶颈

### 5️⃣ 安全漏洞检查
- 评估：是否存在安全风险？
- 关注：SQL注入、密码明文、XSS、权限验证、敏感信息泄露
- 评分标准：5分=无安全问题，3分=有轻微风险，1分=存在严重漏洞

### 6️⃣ 业务逻辑兼容性
- 评估：是否兼容现有业务逻辑？是否会破坏现有功能？
- 关注：API兼容性、数据结构变更、配置变更、向后兼容
- 评分标准：5分=完全兼容，3分=需要适配，1分=破坏性变更

## 📤 输出格式要求

请严格按照以下 Markdown 格式输出（不要包含任何前缀或后缀说明）：

### 1️⃣ 需求实现完整性
**评分**: X/5
**分析**: [详细分析内容，100-200字]
**关键发现**:
- 发现1
- 发现2
**建议**:
- 建议1
- 建议2

### 2️⃣ 代码规范检查
**评分**: X/5
**分析**: [详细分析内容]
**关键发现**:
- 发现1
**建议**:
- 建议1

### 3️⃣ Bug 分析
**评分**: X/5
**分析**: [详细分析内容]
**关键发现**:
- 发现1
**建议**:
- 建议1

### 4️⃣ 性能瓶颈分析
**评分**: X/5
**分析**: [详细分析内容]
**关键发现**:
- 发现1
**建议**:
- 建议1

### 5️⃣ 安全漏洞检查
**评分**: X/5
**分析**: [详细分析内容]
**关键发现**:
- 发现1
**建议**:
- 建议1

### 6️⃣ 业务逻辑兼容性
**评分**: X/5
**分析**: [详细分析内容]
**关键发现**:
- 发现1
**建议**:
- 建议1

请现在开始审查！保持客观、专业，关注实际问题，避免过度解读。`;

    return prompt;
  }

  /**
   * 解析 AI 返回的审查结果
   */
  private parseAIResponse(text: string): AIReviewResult['dimensions'] {
    const dimensions: AIReviewResult['dimensions'] = {
      completeness: this.parseDimension(text, '1️⃣ 需求实现完整性'),
      standards: this.parseDimension(text, '2️⃣ 代码规范检查'),
      bugs: this.parseDimension(text, '3️⃣ Bug 分析'),
      performance: this.parseDimension(text, '4️⃣ 性能瓶颈分析'),
      security: this.parseDimension(text, '5️⃣ 安全漏洞检查'),
      compatibility: this.parseDimension(text, '6️⃣ 业务逻辑兼容性'),
    };

    return dimensions;
  }

  /**
   * 解析单个维度的分析结果
   */
  private parseDimension(text: string, dimensionTitle: string): DimensionAnalysis {
    const pattern = new RegExp(
      `### ${dimensionTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\s\\S]*?)(?=###|$)`,
      'i'
    );

    const match = text.match(pattern);
    if (!match) {
      return {
        score: 3,
        content: '无法解析AI审查结果',
        findings: [],
        suggestions: [],
      };
    }

    const content = match[1].trim();

    // 提取评分
    const scoreMatch = content.match(/\*\*评分\*\*:\s*(\d+)/i);
    const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 3;

    // 提取分析内容
    const analysisMatch = content.match(/\*\*分析\*\*:\s*(.+?)(?=\*\*|$)/is);
    const analysis = analysisMatch ? analysisMatch[1].trim() : '';

    // 提取关键发现
    const findingsMatch = content.match(/\*\*关键发现\*\*:\s*([\s\S]*?)(?=\*\*|$)/i);
    const findings = findingsMatch
      ? findingsMatch[1]
          .split('\n')
          .filter(line => line.trim().startsWith('-'))
          .map(line => line.replace(/^-\s*/, '').trim())
      : [];

    // 提取建议
    const suggestionsMatch = content.match(/\*\*建议\*\*:\s*([\s\S]*?)(?=###|$)/i);
    const suggestions = suggestionsMatch
      ? suggestionsMatch[1]
          .split('\n')
          .filter(line => line.trim().startsWith('-'))
          .map(line => line.replace(/^-\s*/, '').trim())
      : [];

    return {
      score,
      content: analysis,
      findings,
      suggestions,
    };
  }

  /**
   * 判断审查是否通过
   */
  private isReviewPassed(dimensions: AIReviewResult['dimensions']): boolean {
    // 如果所有维度评分都 >= 3，且安全评分 >= 4，则通过
    const allScores = Object.values(dimensions).map(d => d.score);
    const avgScore = allScores.reduce((sum, s) => sum + s, 0) / allScores.length;

    return avgScore >= 3 && dimensions.security.score >= 4;
  }

  /**
   * 统计问题数量
   */
  private countIssues(dimensions: AIReviewResult['dimensions'], type: 'error' | 'warning'): number {
    let count = 0;

    for (const dimension of Object.values(dimensions)) {
      if (type === 'error' && dimension.score <= 2) {
        count += dimension.findings.length;
      } else if (type === 'warning' && dimension.score === 3) {
        count += dimension.findings.length;
      }
    }

    return count;
  }

  /**
   * 从维度分析中提取具体问题
   */
  private extractIssues(dimensions: AIReviewResult['dimensions'], files: FileChange[]) {
    const issues = [];

    // 提取每个维度中评分低的问题
    const dimensionNames: Record<keyof typeof dimensions, string> = {
      completeness: '需求实现完整性',
      standards: '代码规范',
      bugs: 'Bug分析',
      performance: '性能优化',
      security: '安全检查',
      compatibility: '兼容性',
    };

    for (const [key, dimension] of Object.entries(dimensions)) {
      if (dimension.score <= 3) {
        for (const finding of dimension.findings) {
          issues.push({
            severity: dimension.score <= 2 ? ('error' as const) : ('warning' as const),
            file: files[0]?.path || '',
            message: `[${dimensionNames[key as keyof typeof dimensions]}] ${finding}`,
            rule: `AI-${key}`,
          });
        }
      }
    }

    return issues;
  }

  /**
   * 获取空结果（无文件时）
   */
  private getEmptyResult(duration: number): AIReviewResult {
    return {
      checker: 'AI Review',
      passed: true,
      errorCount: 0,
      warningCount: 0,
      issues: [],
      dimensions: {
        completeness: { score: 5, content: '无变更', findings: [], suggestions: [] },
        standards: { score: 5, content: '无变更', findings: [], suggestions: [] },
        bugs: { score: 5, content: '无变更', findings: [], suggestions: [] },
        performance: { score: 5, content: '无变更', findings: [], suggestions: [] },
        security: { score: 5, content: '无变更', findings: [], suggestions: [] },
        compatibility: { score: 5, content: '无变更', findings: [], suggestions: [] },
      },
      duration,
    };
  }

  /**
   * 获取降级结果（API 失败时）
   */
  private getFallbackResult(error: unknown, duration: number): AIReviewResult {
    debugLog('AI审查失败，返回降级结果');

    return {
      checker: 'AI Review',
      passed: false,
      errorCount: 0,
      warningCount: 1,
      issues: [
        {
          severity: 'warning',
          file: '',
          message: `AI审查服务暂时不可用: ${error instanceof Error ? error.message : String(error)}`,
          rule: 'AI-error',
        },
      ],
      dimensions: {
        completeness: { score: 3, content: 'AI审查失败', findings: [], suggestions: [] },
        standards: { score: 3, content: 'AI审查失败', findings: [], suggestions: [] },
        bugs: { score: 3, content: 'AI审查失败', findings: [], suggestions: [] },
        performance: { score: 3, content: 'AI审查失败', findings: [], suggestions: [] },
        security: { score: 3, content: 'AI审查失败', findings: [], suggestions: [] },
        compatibility: { score: 3, content: 'AI审查失败', findings: [], suggestions: [] },
      },
      duration,
    };
  }
}
