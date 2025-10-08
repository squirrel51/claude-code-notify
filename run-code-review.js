#!/usr/bin/env node
/**
 * 代码审查入口脚本 - 用于 Claude Code Hook 触发
 *
 * 使用方式：
 * 1. 在 ~/.claude/settings.json 中配置 Stop Hook
 * 2. 每次 Claude 完成回复时会自动触发代码审查
 * 3. 审查报告会保存到 .claude/reviews/ 目录
 */

import { runCodeReview } from './dist/code-reviewer/index.js';

// 执行代码审查
runCodeReview({
  force: false,  // 不强制执行，会检查 REVIEW_ENABLED 和 minChanges
  output: {
    console: true,   // 在终端输出审查结果
    file: true,      // 保存报告文件（根据 REVIEW_SAVE_REPORT 配置）
    email: false,    // 发送邮件（根据 REVIEW_SEND_EMAIL 配置）
  }
})
  .then(report => {
    if (report) {
      console.log('\n✅ 代码审查完成！');

      // 如果有严重错误，返回退出码 1（可选，用于 CI/CD）
      if (report.summary.totalErrors > 0 || report.overallRating === 'poor') {
        console.log('⚠️  发现严重问题，请查看审查报告');
        process.exit(0);  // 不阻塞 Claude，正常退出
      } else {
        process.exit(0);
      }
    } else {
      // 审查被跳过（未启用或变更文件不足）
      process.exit(0);
    }
  })
  .catch(error => {
    console.error('\n❌ 代码审查失败:', error.message);
    // 审查失败不应阻塞 Claude 的正常工作流
    process.exit(0);
  });
