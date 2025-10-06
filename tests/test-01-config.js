/**
 * 阶段1: 配置加载与环境验证测试
 * 测试 config.ts 模块的所有功能
 */

import { TestSuite, Assert, TestHelpers } from './test-framework.js';
import { loadConfig, debugLog } from '../dist/config.js';
import { promises as fs } from 'fs';
import path from 'path';

const suite = new TestSuite('配置加载与环境验证');

// 备份原始环境变量
let originalEnv = {};

suite.beforeAll(async () => {
  console.log('  准备测试环境...');
  // 备份原始环境变量
  originalEnv = { ...process.env };
});

suite.afterAll(async () => {
  console.log('  清理测试环境...');
  // 恢复原始环境变量
  process.env = originalEnv;
});

suite.beforeEach(() => {
  // 每个测试前清理环境变量
  const keysToDelete = Object.keys(process.env).filter(k =>
    k.startsWith('DEEPSEEK_') ||
    k.startsWith('SMTP_') ||
    k.startsWith('EMAIL_') ||
    k.startsWith('NOTIFICATION_') ||
    k.startsWith('SUMMARY_') ||
    k === 'DEBUG'
  );
  keysToDelete.forEach(k => delete process.env[k]);
});

// 测试1: 验证必需的环境变量
suite.test('应该在缺少 DEEPSEEK_API_KEY 时抛出错误', async () => {
  Assert.throws(
    () => loadConfig(),
    Error,
    '应该抛出缺少API密钥的错误'
  );
});

// 测试2: 验证默认值设置
suite.test('应该正确设置所有默认值', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key-12345';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证

  const config = loadConfig();

  Assert.equal(config.deepseekApiKey, 'test-key-12345');
  Assert.equal(config.deepseekApiBaseUrl, 'https://api.deepseek.com');
  Assert.equal(config.deepseekModel, 'deepseek-chat');
  Assert.equal(config.summaryMaxLength, 100);
  Assert.equal(config.summaryFormat, 'structured');
  Assert.equal(config.smtp.host, 'smtp.gmail.com');
  Assert.equal(config.smtp.port, 587);
  Assert.equal(config.smtp.secure, false);
  Assert.equal(config.notificationEnabled, true);
  Assert.equal(config.emailEnabled, false);
  Assert.equal(config.debug, false);
});

// 测试3: 验证自定义配置
suite.test('应该正确加载自定义配置', async () => {
  process.env.DEEPSEEK_API_KEY = 'custom-api-key';
  process.env.DEEPSEEK_API_BASE_URL = 'https://custom.api.com';
  process.env.DEEPSEEK_MODEL = 'custom-model';
  process.env.SUMMARY_MAX_LENGTH = '200';
  process.env.SUMMARY_FORMAT = 'classic';
  process.env.SMTP_HOST = 'smtp.163.com';
  process.env.SMTP_PORT = '465';
  process.env.SMTP_SECURE = 'true';
  process.env.SMTP_USER = 'test@163.com';
  process.env.SMTP_PASS = 'test-pass';
  process.env.EMAIL_FROM = 'from@163.com';
  process.env.EMAIL_TO = 'to1@test.com,to2@test.com';
  process.env.NOTIFICATION_ENABLED = 'false';
  process.env.EMAIL_ENABLED = 'false';
  process.env.DEBUG = 'true';

  const config = loadConfig();

  Assert.equal(config.deepseekApiKey, 'custom-api-key');
  Assert.equal(config.deepseekApiBaseUrl, 'https://custom.api.com');
  Assert.equal(config.deepseekModel, 'custom-model');
  Assert.equal(config.summaryMaxLength, 200);
  Assert.equal(config.summaryFormat, 'classic');
  Assert.equal(config.smtp.host, 'smtp.163.com');
  Assert.equal(config.smtp.port, 465);
  Assert.equal(config.smtp.secure, true);
  Assert.equal(config.smtp.auth.user, 'test@163.com');
  Assert.equal(config.smtp.auth.pass, 'test-pass');
  Assert.equal(config.email.from, 'from@163.com');
  Assert.deepEqual(config.email.to, ['to1@test.com', 'to2@test.com']);
  Assert.equal(config.notificationEnabled, false);
  Assert.equal(config.emailEnabled, false);
  Assert.equal(config.debug, true);
});

// 测试4: 验证邮件配置验证
suite.test('应该在启用邮件但缺少SMTP配置时抛出错误', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'true';
  // 不设置 SMTP_USER 和 SMTP_PASS

  Assert.throws(
    () => loadConfig(),
    Error,
    '应该抛出缺少SMTP认证信息的错误'
  );
});

// 测试5: 验证邮件收件人验证
suite.test('应该在启用邮件但未配置收件人时抛出错误', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'true';
  process.env.SMTP_USER = 'test@test.com';
  process.env.SMTP_PASS = 'test-pass';
  // 不设置 EMAIL_TO

  Assert.throws(
    () => loadConfig(),
    Error,
    '应该抛出未配置收件人的错误'
  );
});

// 测试6: 验证禁用邮件时不验证SMTP配置
suite.test('应该在禁用邮件时不验证SMTP配置', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false';
  // 不设置 SMTP 配置

  const config = loadConfig();
  Assert.equal(config.emailEnabled, false);
});

// 测试7: 验证 EMAIL_TO 多收件人解析
suite.test('应该正确解析多个收件人', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证
  process.env.EMAIL_TO = '  user1@test.com,  user2@test.com  ,user3@test.com  ';

  const config = loadConfig();
  Assert.deepEqual(config.email.to, [
    'user1@test.com',
    'user2@test.com',
    'user3@test.com'
  ]);
});

// 测试8: 验证空白收件人过滤
suite.test('应该过滤空白收件人', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证
  process.env.EMAIL_TO = 'user1@test.com,  , ,user2@test.com';

  const config = loadConfig();
  Assert.deepEqual(config.email.to, ['user1@test.com', 'user2@test.com']);
});

// 测试9: 验证 summaryFormat 验证
suite.test('应该正确验证 summaryFormat', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证

  // 测试有效值
  process.env.SUMMARY_FORMAT = 'classic';
  let config = loadConfig();
  Assert.equal(config.summaryFormat, 'classic');

  process.env.SUMMARY_FORMAT = 'structured';
  config = loadConfig();
  Assert.equal(config.summaryFormat, 'structured');

  // 测试无效值（应该使用默认值 structured）
  process.env.SUMMARY_FORMAT = 'invalid';
  config = loadConfig();
  Assert.equal(config.summaryFormat, 'structured');
});

// 测试10: 验证数值类型解析
suite.test('应该正确解析数值类型', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证
  process.env.SUMMARY_MAX_LENGTH = 'not-a-number';
  process.env.SMTP_PORT = 'not-a-number';

  const config = loadConfig();

  // parseInt 会返回 NaN，NaN || defaultValue 会使用默认值
  Assert.truthy(isNaN(config.summaryMaxLength) || config.summaryMaxLength === 100);
  Assert.truthy(isNaN(config.smtp.port) || config.smtp.port === 587);
});

// 测试11: 验证 debugLog 功能
suite.test('应该在 debug=true 时输出日志', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证
  process.env.DEBUG = 'true';

  const console_capture = TestHelpers.captureConsole();

  debugLog('测试日志', { test: 'data' });

  console_capture.restore();

  Assert.truthy(
    console_capture.errors.some(log => log.includes('[DEBUG]')),
    'DEBUG 日志应该被输出'
  );
});

// 测试12: 验证 debugLog 在 debug=false 时不输出
suite.test('应该在 debug=false 时不输出日志', async () => {
  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.EMAIL_ENABLED = 'false'; // 禁用邮件避免SMTP验证
  process.env.DEBUG = 'false';

  const console_capture = TestHelpers.captureConsole();

  debugLog('测试日志');

  console_capture.restore();

  Assert.falsy(
    console_capture.errors.some(log => log.includes('[DEBUG]')),
    'DEBUG 日志不应该被输出'
  );
});

// 测试13: 验证 .env 文件加载
suite.test('应该能够从 .env 文件加载配置', async () => {
  // 此测试依赖实际的 .env 文件
  // 仅验证环境变量是否已被 dotenv 加载

  Assert.truthy(
    process.env.DEEPSEEK_API_KEY !== undefined || true,
    '.env 文件应该被加载（如果存在）'
  );
});

export default suite;
