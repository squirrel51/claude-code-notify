/**
 * 代码审查系统 - 主入口和编排器
 */

// 配置全局代理支持（支持原生fetch API）
import { ProxyAgent, setGlobalDispatcher } from 'undici';

// 从环境变量读取代理配置
const proxyUrl =
  process.env.https_proxy ||
  process.env.HTTPS_PROXY ||
  process.env.http_proxy ||
  process.env.HTTP_PROXY;

if (proxyUrl) {
  // 设置全局代理
  const proxyAgent = new ProxyAgent(proxyUrl);
  setGlobalDispatcher(proxyAgent);
  console.log(`✓ 已启用代理: ${proxyUrl}`);
}

import { GitAnalyzer } from './git-analyzer.js';
import { TypeScriptChecker } from './typescript-checker.js';
import { ESLintChecker } from './eslint-checker.js';
import { PrettierChecker } from './prettier-checker.js';
import { CustomRulesChecker } from './custom-rules.js';
import { AIReviewer } from './ai-reviewer.js';
import { ReportGenerator } from './report-generator.js';
import type {
  ReviewReport,
  ReviewOptions,
  OutputOptions,
  AIReviewResult,
  DimensionAnalysis,
} from './types.js';
import { loadConfig, debugLog } from '../config.js';
import {
  ReviewError,
  ErrorType,
  parseCommonError,
  showProgress,
  showSuccess,
  showInfo,
} from './error-handler.js';

/**
 * 执行完整的代码审查流程
 * @param options 审查选项
 * @returns 审查报告
 */
export async function runCodeReview(options?: ReviewOptions): Promise<ReviewReport | null> {
  const config = loadConfig();

  debugLog('====================================');
  debugLog('代码审查系统：开始执行');
  debugLog('====================================');

  // 检查是否启用
  if (!config.review.enabled && !options?.force) {
    showInfo('代码审查功能未启用（REVIEW_ENABLED=false）');
    return null;
  }

  const projectRoot = process.cwd();

  try {
    // 1. Git 分析 - 获取变更文件
    showProgress(1, 5, 'Git 分析...');
    const gitAnalyzer = new GitAnalyzer(projectRoot);

    // 检查是否在 Git 仓库中
    const isGitRepo = await gitAnalyzer.isGitRepository();
    if (!isGitRepo) {
      throw new ReviewError(ErrorType.GIT_NOT_REPOSITORY);
    }

    const files = options?.files
      ? options.files.map(path => ({
          path,
          changeType: 'M' as const,
        }))
      : await gitAnalyzer.getChangedFiles();

    debugLog(`Git 分析完成：找到 ${files.length} 个变更文件`);

    // 检查是否满足最小变更数量
    if (files.length < config.review.minChanges && !options?.force) {
      showInfo(
        `变更文件数（${files.length}）小于最小触发数（${config.review.minChanges}），跳过审查`
      );
      return null;
    }

    if (files.length === 0) {
      throw new ReviewError(ErrorType.GIT_NO_CHANGES);
    }

    console.log(`\n🔍 发现 ${files.length} 个变更文件，开始代码审查...\n`);

    // 2. 并发执行 TypeScript、ESLint、Prettier 和自定义规则检查
    showProgress(2, 5, 'TypeScript & ESLint & Prettier & Custom Rules 检查（并发执行）...');

    const [typescriptResult, eslintResult, prettierResult, customRulesResult] = await Promise.all([
      config.review.checkers.typescript.enabled
        ? new TypeScriptChecker(projectRoot).check(files.map(f => f.path))
        : createEmptyResult('TypeScript'),
      config.review.checkers.eslint.enabled
        ? new ESLintChecker(projectRoot).check(files.map(f => f.path))
        : createEmptyResult('ESLint'),
      config.review.checkers.prettier.enabled
        ? new PrettierChecker(projectRoot).check(files.map(f => f.path))
        : createEmptyResult('Prettier'),
      config.review.checkers.customRules.enabled
        ? new CustomRulesChecker(projectRoot).check(files.map(f => f.path))
        : createEmptyResult('Custom Rules'),
    ]);

    debugLog('TypeScript & ESLint & Prettier & Custom Rules 检查完成');

    // 3. AI 审查
    showProgress(3, 5, 'AI 智能审查...');

    const aiResult = config.review.checkers.ai.enabled
      ? await new AIReviewer().review(files)
      : createEmptyAIResult();

    debugLog('AI 审查完成');

    // 4. 生成报告
    showProgress(4, 5, '生成审查报告...');

    const generator = new ReportGenerator(projectRoot);
    const report = generator.generate({
      files,
      typescript: typescriptResult,
      eslint: eslintResult,
      prettier: prettierResult,
      customRules: customRulesResult,
      ai: aiResult,
    });

    debugLog('报告生成完成');

    // 5. 输出报告
    showProgress(5, 5, '输出审查报告...');

    const outputOptions: OutputOptions = {
      console: options?.output?.console ?? true,
      file: options?.output?.file ?? config.review.saveReport,
      email: options?.output?.email ?? config.review.sendEmail,
    };

    await generator.output(report, outputOptions);

    showSuccess('代码审查完成！');

    debugLog('\n====================================');
    debugLog('代码审查系统：执行完成');
    debugLog('====================================\n');

    return report;
  } catch (error) {
    const reviewError = parseCommonError(error);
    console.error(reviewError.getFriendlyMessage());

    if (reviewError.isFatal()) {
      debugLog('代码审查系统：致命错误，中止执行');
      throw reviewError;
    }

    debugLog('代码审查系统：非致命错误，继续执行');
    return null;
  }
}

/**
 * 创建空的检查结果（当检查器被禁用时）
 */
function createEmptyResult(checker: string) {
  return {
    checker,
    passed: true,
    errorCount: 0,
    warningCount: 0,
    issues: [],
    duration: 0,
  };
}

/**
 * 创建空的 AI 审查结果
 */
function createEmptyAIResult(): AIReviewResult {
  const emptyDimension: DimensionAnalysis = {
    score: 5,
    content: '检查器未启用',
    findings: [],
    suggestions: [],
  };

  return {
    checker: 'AI Review',
    passed: true,
    errorCount: 0,
    warningCount: 0,
    issues: [],
    dimensions: {
      completeness: emptyDimension,
      standards: emptyDimension,
      bugs: emptyDimension,
      performance: emptyDimension,
      security: emptyDimension,
      compatibility: emptyDimension,
    },
    duration: 0,
  };
}

// 如果直接运行这个文件（命令行调用）
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  runCodeReview({ force: true, output: { console: true, file: true, email: false } })
    .then(report => {
      if (report) {
        console.log('\n✅ 代码审查完成！');
        process.exit(report.overallRating === 'poor' || report.summary.totalErrors > 0 ? 1 : 0);
      } else {
        console.log('\n⏭️ 跳过代码审查');
        process.exit(0);
      }
    })
    .catch(error => {
      console.error('\n❌ 代码审查失败:', error.message);
      process.exit(1);
    });
}
