#!/usr/bin/env node
/**
 * 测试运行器主文件
 * 运行所有测试套件并生成完整报告
 */

import { TestRunner } from './test-framework.js';
import { promises as fs } from 'fs';
import path from 'path';

// 导入所有测试套件
import configTests from './test-01-config.js';
import transcriptTests from './test-02-transcript-parser.js';
import summarizerTests from './test-03-summarizer.js';
import smartDetectorTests from './test-04-smart-detector.js';
import notifierTests from './test-05-notifier.js';
import emailTests from './test-06-email-sender.js';
import integrationTests from './test-07-integration.js';
import edgeCasesTests from './test-08-edge-cases.js';

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m'
};

function colorize(text, color) {
  return `${colors[color]}${text}${colors.reset}`;
}

// 主函数
async function main() {
  console.log('\n' + '='.repeat(80));
  console.log(colorize('Claude Code Hooks - 完整测试套件', 'cyan'));
  console.log('='.repeat(80));
  console.log(`开始时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log(`Node版本: ${process.version}`);
  console.log(`平台: ${process.platform} ${process.arch}`);
  console.log('='.repeat(80) + '\n');

  // 创建测试运行器
  const runner = new TestRunner();

  // 添加所有测试套件
  runner.addSuite(configTests);
  runner.addSuite(transcriptTests);
  runner.addSuite(summarizerTests);
  runner.addSuite(smartDetectorTests);
  runner.addSuite(notifierTests);
  runner.addSuite(emailTests);
  runner.addSuite(integrationTests);
  runner.addSuite(edgeCasesTests);

  console.log(colorize(`✓ 已加载 ${runner.suites.length} 个测试套件\n`, 'green'));

  // 运行所有测试
  const summary = await runner.runAll();

  // 生成详细报告
  await generateDetailedReport(summary);

  // 打印最终结果
  console.log('\n' + '='.repeat(80));
  console.log(colorize('最终测试结果', 'bright'));
  console.log('='.repeat(80));

  if (summary.failed === 0) {
    console.log(colorize(`\n🎉 恭喜！所有测试都通过了！`, 'green'));
    console.log(colorize(`总计: ${summary.total} 个测试`, 'green'));
    console.log(colorize(`通过率: ${summary.passRate}%`, 'green'));
    console.log(colorize(`总耗时: ${summary.duration}ms\n`, 'green'));
  } else {
    console.log(colorize(`\n⚠️ 有 ${summary.failed} 个测试失败`, 'red'));
    console.log(colorize(`总计: ${summary.total} 个测试`, 'yellow'));
    console.log(colorize(`通过: ${summary.passed} 个 (${summary.passRate}%)`, 'yellow'));
    console.log(colorize(`失败: ${summary.failed} 个`, 'red'));
    console.log(colorize(`总耗时: ${summary.duration}ms\n`, 'yellow'));
  }

  console.log('='.repeat(80) + '\n');

  // 退出码
  process.exit(summary.failed > 0 ? 1 : 0);
}

// 生成详细的 HTML 报告
async function generateDetailedReport(summary) {
  const reportDir = path.join(process.cwd(), 'tests', 'reports');
  await fs.mkdir(reportDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const htmlFile = path.join(reportDir, `test-report-${timestamp}.html`);

  const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>测试报告 - Claude Code Hooks</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background: #f5f7fa;
      padding: 20px;
    }

    .container {
      max-width: 1200px;
      margin: 0 auto;
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
      overflow: hidden;
    }

    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      text-align: center;
    }

    .header h1 {
      font-size: 2em;
      margin-bottom: 10px;
    }

    .header .timestamp {
      opacity: 0.9;
      font-size: 0.9em;
    }

    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      padding: 30px;
      background: #f8f9fa;
    }

    .stat-card {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.05);
      text-align: center;
    }

    .stat-card .number {
      font-size: 2.5em;
      font-weight: bold;
      margin: 10px 0;
    }

    .stat-card .label {
      color: #666;
      font-size: 0.9em;
      text-transform: uppercase;
    }

    .stat-card.total .number { color: #667eea; }
    .stat-card.passed .number { color: #48bb78; }
    .stat-card.failed .number { color: #f56565; }
    .stat-card.skipped .number { color: #ed8936; }

    .results {
      padding: 30px;
    }

    .test-group {
      margin-bottom: 30px;
    }

    .test-group h2 {
      font-size: 1.3em;
      margin-bottom: 15px;
      padding-bottom: 10px;
      border-bottom: 2px solid #e2e8f0;
    }

    .test-item {
      padding: 12px 15px;
      margin: 8px 0;
      border-radius: 6px;
      display: flex;
      align-items: center;
      gap: 10px;
      transition: all 0.2s;
    }

    .test-item:hover {
      transform: translateX(5px);
    }

    .test-item.passed {
      background: #f0fff4;
      border-left: 4px solid #48bb78;
    }

    .test-item.failed {
      background: #fff5f5;
      border-left: 4px solid #f56565;
    }

    .test-item.skipped {
      background: #fffaf0;
      border-left: 4px solid #ed8936;
    }

    .test-icon {
      font-size: 1.2em;
      flex-shrink: 0;
    }

    .test-name {
      flex: 1;
      font-weight: 500;
    }

    .test-duration {
      color: #718096;
      font-size: 0.85em;
    }

    .error-details {
      margin-top: 10px;
      padding: 12px;
      background: #fff;
      border-radius: 4px;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 0.85em;
      color: #c53030;
      white-space: pre-wrap;
      word-break: break-all;
    }

    .footer {
      background: #2d3748;
      color: white;
      padding: 20px 30px;
      text-align: center;
      font-size: 0.9em;
    }

    .progress-bar {
      height: 8px;
      background: #e2e8f0;
      border-radius: 4px;
      overflow: hidden;
      margin: 20px 0;
    }

    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #48bb78 0%, #38a169 100%);
      transition: width 0.3s;
    }

    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.85em;
      font-weight: 600;
    }

    .badge.success {
      background: #c6f6d5;
      color: #22543d;
    }

    .badge.warning {
      background: #feebc8;
      color: #7c2d12;
    }

    .badge.error {
      background: #fed7d7;
      color: #742a2a;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🧪 Claude Code Hooks 测试报告</h1>
      <div class="timestamp">
        生成时间: ${new Date().toLocaleString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })}
      </div>
      <div style="margin-top: 15px;">
        ${summary.failed === 0
          ? '<span class="badge success">✓ 全部通过</span>'
          : `<span class="badge error">✗ ${summary.failed} 个失败</span>`
        }
      </div>
    </div>

    <div class="summary">
      <div class="stat-card total">
        <div class="label">总测试数</div>
        <div class="number">${summary.total}</div>
      </div>
      <div class="stat-card passed">
        <div class="label">通过</div>
        <div class="number">${summary.passed}</div>
      </div>
      <div class="stat-card failed">
        <div class="label">失败</div>
        <div class="number">${summary.failed}</div>
      </div>
      <div class="stat-card skipped">
        <div class="label">跳过</div>
        <div class="number">${summary.skipped}</div>
      </div>
    </div>

    <div style="padding: 0 30px;">
      <div style="text-align: center; margin: 20px 0;">
        <div style="font-size: 2em; font-weight: bold; color: ${summary.failed === 0 ? '#48bb78' : '#f56565'}">
          ${summary.passRate}%
        </div>
        <div style="color: #718096; font-size: 0.9em;">通过率</div>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${summary.passRate}%"></div>
      </div>
      <div style="text-align: center; color: #718096; font-size: 0.9em; margin-bottom: 20px;">
        总耗时: ${(summary.duration / 1000).toFixed(2)} 秒
      </div>
    </div>

    <div class="results">
      ${generateTestGroupsHTML(summary.results)}
    </div>

    <div class="footer">
      <div>Claude Code Hooks - 自动化测试报告</div>
      <div style="margin-top: 5px; opacity: 0.8;">
        Node ${process.version} | ${process.platform} ${process.arch}
      </div>
    </div>
  </div>
</body>
</html>
  `.trim();

  await fs.writeFile(htmlFile, html, 'utf-8');
  console.log(`\n📄 HTML 报告已生成: ${htmlFile}\n`);
}

// 生成测试组 HTML
function generateTestGroupsHTML(results) {
  const groups = {};

  results.forEach(result => {
    const [suiteName, testName] = result.name.split(' > ');
    if (!groups[suiteName]) {
      groups[suiteName] = [];
    }
    groups[suiteName].push({ ...result, testName });
  });

  return Object.entries(groups)
    .map(([suiteName, tests]) => `
      <div class="test-group">
        <h2>${suiteName}</h2>
        ${tests.map(test => `
          <div class="test-item ${test.status}">
            <div class="test-icon">
              ${test.status === 'passed' ? '✓' : test.status === 'failed' ? '✗' : '⊘'}
            </div>
            <div class="test-name">${test.testName}</div>
            <div class="test-duration">${test.duration}ms</div>
            ${test.error ? `
              <div class="error-details">
                错误: ${escapeHtml(test.error)}
                ${test.stack ? `\n\n堆栈:\n${escapeHtml(test.stack)}` : ''}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    `).join('');
}

// HTML 转义
function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

// 运行主函数
main().catch(err => {
  console.error(colorize('\n✗ 测试运行器崩溃:', 'red'), err);
  process.exit(1);
});
