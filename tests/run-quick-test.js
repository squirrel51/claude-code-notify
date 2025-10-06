#!/usr/bin/env node
/**
 * 快速测试运行器 - 运行核心测试套件
 * 跳过耗时的集成测试
 */

import { TestRunner } from './test-framework.js';

// 导入核心测试套件
import configTests from './test-01-config.js';
import summarizerTests from './test-03-summarizer.js';
import smartDetectorTests from './test-04-smart-detector.js';

async function main() {
  console.log('\n' + '='.repeat(80));
  console.log('快速测试模式 - 运行核心功能测试');
  console.log('='.repeat(80) + '\n');

  const runner = new TestRunner();

  // 只添加核心测试套件
  runner.addSuite(configTests);
  runner.addSuite(summarizerTests);
  runner.addSuite(smartDetectorTests);

  console.log(`已加载 ${runner.suites.length} 个核心测试套件\n`);

  const summary = await runner.runAll();

  console.log('\n' + '='.repeat(80));
  console.log('快速测试完成');
  console.log('='.repeat(80));
  console.log(`总计: ${summary.total} 个测试`);
  console.log(`通过: ${summary.passed} 个 (${summary.passRate}%)`);
  console.log(`失败: ${summary.failed} 个`);
  console.log(`耗时: ${summary.duration}ms`);
  console.log('='.repeat(80) + '\n');

  process.exit(summary.failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('测试运行失败:', err);
  process.exit(1);
});
