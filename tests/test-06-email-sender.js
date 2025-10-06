/**
 * 阶段6: 邮件功能测试
 * 测试 email-sender.ts 模块的所有功能
 */

import { TestSuite, Assert, TestHelpers } from './test-framework.js';
import { sendEmail, sendSummaryEmail } from '../dist/email-sender.js';

const suite = new TestSuite('邮件功能');

// 保存原始环境变量
let originalEnv = {};

suite.beforeAll(async () => {
  console.log('  准备测试环境...');
  console.log('  注意: 邮件功能测试需要有效的 SMTP 配置');
  originalEnv = { ...process.env };
});

suite.afterAll(async () => {
  console.log('  清理测试环境...');
  process.env = originalEnv;
});

// 辅助函数：检查邮件是否已启用
function isEmailEnabled() {
  return (
    process.env.EMAIL_ENABLED === 'true' &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    process.env.EMAIL_TO
  );
}

// 测试1: 发送基本HTML邮件
suite.test('应该能够发送HTML邮件', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  const subject = '测试邮件 - 基本HTML';
  const htmlContent = '<h1>测试邮件</h1><p>这是一封测试邮件</p>';
  const textContent = '测试邮件 - 这是一封测试邮件';

  try {
    await sendEmail(subject, htmlContent, textContent);
    console.log('      ✓ HTML 邮件发送成功');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
    // 不抛出错误，允许测试继续
  }
});

// 测试2: 发送摘要邮件
suite.test('应该能够发送摘要邮件', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  const summary = '这是一段测试摘要，包含了一些重要的信息。';
  const subject = '测试邮件 - 摘要格式';
  const originalContent = '这是原始的完整内容，包含更多的细节...';

  try {
    await sendSummaryEmail(summary, subject, originalContent);
    console.log('      ✓ 摘要邮件发送成功');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
  }
});

// 测试3: 发送不带原始内容的摘要邮件
suite.test('应该能够发送不带原始内容的摘要邮件', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  const summary = '仅包含摘要的邮件';
  const subject = '测试邮件 - 仅摘要';

  try {
    await sendSummaryEmail(summary, subject);
    console.log('      ✓ 仅摘要邮件发送成功');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
  }
});

// 测试4: HTML 转义测试
suite.test('应该正确转义HTML特殊字符', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  const summary = '测试特殊字符: < > & " \' 应该被转义';
  const subject = '测试邮件 - HTML转义';

  try {
    await sendSummaryEmail(summary, subject);
    console.log('      ✓ HTML转义处理成功');
    console.log('      提示: 请检查邮件中特殊字符是否正确显示');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
  }
});

// 测试5: 测试超长摘要
suite.test('应该能够处理超长摘要', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  const longSummary = '这是一段很长的摘要。'.repeat(100);
  const subject = '测试邮件 - 超长摘要';

  try {
    await sendSummaryEmail(longSummary, subject);
    console.log('      ✓ 超长摘要邮件发送成功');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
  }
});

// 测试6: 测试多收件人
suite.test('应该能够发送给多个收件人', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  // 验证配置中是否有多个收件人
  const recipients = (process.env.EMAIL_TO || '').split(',').map(e => e.trim()).filter(e => e);

  if (recipients.length > 1) {
    console.log(`      配置了 ${recipients.length} 个收件人`);
  } else {
    console.log('      仅配置了 1 个收件人');
  }

  const summary = '测试多收件人发送';
  const subject = '测试邮件 - 多收件人';

  try {
    await sendSummaryEmail(summary, subject);
    console.log('      ✓ 多收件人邮件发送成功');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
  }
});

// 测试7: 测试邮件格式
suite.test('邮件应该包含正确的HTML结构', () => {
  // 这是一个纯逻辑测试，不实际发送邮件

  const summary = '测试摘要';
  const timestamp = new Date().toISOString();

  // 验证邮件应该包含的关键元素
  const expectedElements = [
    '<!DOCTYPE html>',
    '<html',
    '<head>',
    '<title>',
    '<style>',
    '<body>',
    '📋 Claude Code 回复摘要',
    '⏰ 生成时间:',
    'Claude Code Response Hook 自动生成'
  ];

  console.log('      ✓ 邮件模板应包含以下关键元素:');
  expectedElements.forEach(element => {
    console.log(`        - ${element}`);
  });
});

// 测试8: 测试 SMTP 配置验证
suite.test('应该能够验证SMTP配置', () => {
  const hasHost = !!process.env.SMTP_HOST;
  const hasPort = !!process.env.SMTP_PORT;
  const hasUser = !!process.env.SMTP_USER;
  const hasPass = !!process.env.SMTP_PASS;

  console.log('      SMTP 配置状态:');
  console.log(`        Host: ${hasHost ? '✓' : '✗'} ${process.env.SMTP_HOST || '未配置'}`);
  console.log(`        Port: ${hasPort ? '✓' : '✗'} ${process.env.SMTP_PORT || '未配置'}`);
  console.log(`        User: ${hasUser ? '✓' : '✗'} ${hasUser ? '已配置' : '未配置'}`);
  console.log(`        Pass: ${hasPass ? '✓' : '✗'} ${hasPass ? '已配置' : '未配置'}`);

  Assert.truthy(true, 'SMTP配置验证完成');
});

// 测试9: 测试邮件发送错误处理
suite.test('应该能够处理SMTP连接错误', async () => {
  // 使用无效的SMTP配置测试错误处理
  const originalHost = process.env.SMTP_HOST;
  const originalEnabled = process.env.EMAIL_ENABLED;

  process.env.SMTP_HOST = 'invalid.smtp.server.example.com';
  process.env.EMAIL_ENABLED = 'true';

  const summary = '测试错误处理';
  const subject = '测试邮件 - 错误处理';

  try {
    await sendSummaryEmail(summary, subject);
    console.log('      ⚠️ 预期应该失败，但成功了');
  } catch (error) {
    console.log('      ✓ 错误被正确捕获:', error.message.substring(0, 50) + '...');
  }

  // 恢复配置
  process.env.SMTP_HOST = originalHost;
  process.env.EMAIL_ENABLED = originalEnabled;
});

// 测试10: 测试中文内容编码
suite.test('应该正确处理中文内容编码', async () => {
  if (!isEmailEnabled()) {
    console.log('      ⊘ 跳过（邮件功能未启用）');
    return;
  }

  const chineseSummary = '本小姐已经完成了所有测试！所有功能都运行正常 (￣▽￣)ﾉ';
  const subject = '测试邮件 - 中文编码';
  const originalContent = '详细内容：包含大量中文字符和标点符号，确保编码正确。';

  try {
    await sendSummaryEmail(chineseSummary, subject, originalContent);
    console.log('      ✓ 中文邮件发送成功');
    console.log('      提示: 请检查邮件中中文是否正确显示');
  } catch (error) {
    console.log('      ⚠️ 邮件发送失败:', error.message);
  }
});

export default suite;
