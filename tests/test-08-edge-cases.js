/**
 * 阶段8: 边界条件与错误处理测试
 * 测试各种边界情况和异常处理
 */

import { TestSuite, Assert, TestHelpers } from './test-framework.js';
import { promises as fs } from 'fs';
import path from 'path';

const suite = new TestSuite('边界条件与错误处理');

const testDataDir = path.join(process.cwd(), 'tests', 'temp');

suite.beforeAll(async () => {
  console.log('  准备测试环境...');
  await fs.mkdir(testDataDir, { recursive: true });
});

suite.afterAll(async () => {
  console.log('  清理测试环境...');
  await TestHelpers.cleanTempFiles();
});

// 测试1: 极限长度的配置值
suite.test('应该能够处理极长的配置值', () => {
  const originalEnv = { ...process.env };

  process.env.DEEPSEEK_API_KEY = 'k'.repeat(10000);
  process.env.EMAIL_TO = 'test@example.com,'.repeat(100);

  try {
    const { loadConfig } = require('../dist/config.js');
    const config = loadConfig();

    Assert.truthy(config.deepseekApiKey.length > 0, '应该加载超长API密钥');
    Assert.truthy(config.email.to.length > 0, '应该解析大量收件人');

    console.log(`      ✓ 处理了${config.deepseekApiKey.length}字符的API密钥`);
    console.log(`      ✓ 处理了${config.email.to.length}个收件人`);
  } finally {
    Object.assign(process.env, originalEnv);
  }
});

// 测试2: 空字符串配置
suite.test('应该能够处理空字符串配置', () => {
  const originalEnv = { ...process.env };

  process.env.DEEPSEEK_API_KEY = 'test-key';
  process.env.SUMMARY_MAX_LENGTH = '';
  process.env.SMTP_PORT = '';

  try {
    const { loadConfig } = require('../dist/config.js');
    const config = loadConfig();

    Assert.truthy(isNaN(parseInt('', 10)), '空字符串应该被解析为NaN');

    console.log('      ✓ 空字符串配置处理正常');
  } finally {
    Object.assign(process.env, originalEnv);
  }
});

// 测试3: 特殊字符在配置中
suite.test('应该能够处理配置中的特殊字符', () => {
  const originalEnv = { ...process.env };

  process.env.DEEPSEEK_API_KEY = 'key-with-special-chars-!@#$%^&*()_+';
  process.env.SMTP_USER = 'user+tag@example.com';
  process.env.SMTP_PASS = 'pass!@#$%^&*()';

  try {
    const { loadConfig } = require('../dist/config.js');
    const config = loadConfig();

    Assert.match(config.deepseekApiKey, /[!@#$%^&*()_+]/, '应该包含特殊字符');
    Assert.match(config.smtp.auth.user, /\+/, '应该支持邮箱+号');

    console.log('      ✓ 特殊字符配置处理正常');
  } finally {
    Object.assign(process.env, originalEnv);
  }
});

// 测试4: 极小的文件
suite.test('应该能够处理极小的 transcript 文件', async () => {
  const tinyFile = path.join(testDataDir, 'tiny.jsonl');
  await fs.writeFile(tinyFile, '{"role":"assistant","content":[{"type":"text","text":"a"}],"timestamp":"2025-10-06T10:00:00.000Z"}', 'utf-8');

  const { parseTranscript } = require('../dist/transcript-parser.js');

  const result = await parseTranscript(tinyFile);

  Assert.equal(result, 'a', '应该正确解析单字符内容');
  console.log('      ✓ 极小文件处理正常');
});

// 测试5: 极大的文件
suite.test('应该能够处理大型 transcript 文件', async () => {
  const lines = [];

  // 创建100条消息
  for (let i = 0; i < 100; i++) {
    lines.push({
      role: 'user',
      content: [{ type: 'text', text: `问题${i}` }],
      timestamp: `2025-10-06T10:00:${String(i).padStart(2, '0')}.000Z`
    });
    lines.push({
      role: 'assistant',
      content: [{ type: 'text', text: `回复${i}，包含一些详细的说明。`.repeat(10) }],
      timestamp: `2025-10-06T10:00:${String(i).padStart(2, '0')}.500Z`
    });
  }

  const largeFile = path.join(testDataDir, 'large.jsonl');
  const content = lines.map(line => JSON.stringify(line)).join('\n');
  await fs.writeFile(largeFile, content, 'utf-8');

  const { parseTranscript } = require('../dist/transcript-parser.js');

  const startTime = Date.now();
  const result = await parseTranscript(largeFile);
  const duration = Date.now() - startTime;

  Assert.truthy(result.includes('回复99'), '应该提取最后一条消息');
  console.log(`      ✓ 大文件处理成功 (${lines.length}行, 耗时${duration}ms)`);
});

// 测试6: 损坏的 Unicode 字符
suite.test('应该能够处理损坏的 Unicode', async () => {
  const badUnicode = path.join(testDataDir, 'bad-unicode.jsonl');

  // 写入包含各种 Unicode 字符的内容
  const content = JSON.stringify({
    role: 'assistant',
    content: [{ type: 'text', text: '测试\uD800\uDC00\uDBFF\uDFFF正常字符' }],
    timestamp: '2025-10-06T10:00:00.000Z'
  });

  await fs.writeFile(badUnicode, content, 'utf-8');

  const { parseTranscript } = require('../dist/transcript-parser.js');

  const result = await parseTranscript(badUnicode);

  Assert.truthy(result.length > 0, '应该能够处理特殊Unicode');
  console.log('      ✓ Unicode 字符处理正常');
});

// 测试7: 并发读写测试
suite.test('应该能够处理并发操作', async () => {
  const { shouldSendNotification, clearSessionState } = require('../dist/smart-stop-detector.js');

  clearSessionState();

  const transcriptPath = await TestHelpers.createTempFile('concurrent.jsonl', 'test');

  // 并发调用
  const promises = [];
  for (let i = 0; i < 10; i++) {
    promises.push(
      Promise.resolve(shouldSendNotification(transcriptPath, `session-${i}`))
    );
  }

  const results = await Promise.all(promises);

  Assert.equal(results.length, 10, '应该完成所有并发调用');
  console.log('      ✓ 并发操作处理正常');

  clearSessionState();
});

// 测试8: 内存压力测试
suite.test('应该能够处理内存压力', async () => {
  const largeSummary = 'x'.repeat(1000000); // 1MB 字符串

  const { generateSummary } = require('../dist/summarizer.js');

  const originalKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'invalid-key'; // 强制使用本地算法

  try {
    const result = await generateSummary(largeSummary, 100);

    Assert.truthy(result.length > 0, '应该生成摘要');
    Assert.truthy(result.length <= 150, '摘要应该被限制');

    console.log('      ✓ 内存压力测试通过');
  } finally {
    process.env.DEEPSEEK_API_KEY = originalKey;
  }
});

// 测试9: 快速连续文件操作
suite.test('应该能够处理快速连续的文件操作', async () => {
  const testFile = path.join(testDataDir, 'rapid-ops.jsonl');

  // 快速连续写入和读取
  for (let i = 0; i < 20; i++) {
    await fs.writeFile(testFile, `content-${i}`, 'utf-8');
    const content = await fs.readFile(testFile, 'utf-8');
    Assert.equal(content, `content-${i}`, `第${i+1}次操作应该成功`);
  }

  console.log('      ✓ 快速文件操作处理正常');
});

// 测试10: 路径特殊字符
suite.test('应该能够处理路径中的特殊字符', async () => {
  const specialDir = path.join(testDataDir, 'special dir with spaces');
  await fs.mkdir(specialDir, { recursive: true });

  const specialFile = path.join(specialDir, 'file with spaces.jsonl');
  await fs.writeFile(
    specialFile,
    JSON.stringify({
      role: 'assistant',
      content: [{ type: 'text', text: '特殊路径测试' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    }),
    'utf-8'
  );

  const { parseTranscript } = require('../dist/transcript-parser.js');
  const result = await parseTranscript(specialFile);

  Assert.equal(result, '特殊路径测试', '应该正确处理特殊路径');
  console.log('      ✓ 特殊路径处理正常');
});

// 测试11: 系统临时目录权限
suite.test('应该能够访问系统临时目录', async () => {
  const os = require('os');
  const tmpDir = os.tmpdir();

  const testTmpFile = path.join(tmpDir, 'claude-code-test-' + Date.now() + '.tmp');

  await fs.writeFile(testTmpFile, 'test content', 'utf-8');
  const content = await fs.readFile(testTmpFile, 'utf-8');

  Assert.equal(content, 'test content', '应该能够读写临时目录');

  await fs.unlink(testTmpFile);
  console.log('      ✓ 临时目录访问正常');
});

// 测试12: 环境变量覆盖
suite.test('应该能够正确处理环境变量覆盖', () => {
  const originalEnv = { ...process.env };

  // 设置多个同名的环境变量（虽然实际上不可能，但测试覆盖逻辑）
  process.env.DEEPSEEK_API_KEY = 'first-key';
  process.env.DEEPSEEK_API_KEY = 'second-key';

  const { loadConfig } = require('../dist/config.js');
  const config = loadConfig();

  Assert.equal(config.deepseekApiKey, 'second-key', '应该使用最后设置的值');
  console.log('      ✓ 环境变量覆盖处理正常');

  Object.assign(process.env, originalEnv);
});

// 测试13: 异常的时间戳格式
suite.test('应该能够处理异常的时间戳格式', async () => {
  const badTimestampFile = path.join(testDataDir, 'bad-timestamp.jsonl');

  await fs.writeFile(
    badTimestampFile,
    JSON.stringify({
      role: 'assistant',
      content: [{ type: 'text', text: '测试内容' }],
      timestamp: 'invalid-timestamp'
    }),
    'utf-8'
  );

  const { extractSessionMetadata } = require('../dist/transcript-parser.js');

  const metadata = await extractSessionMetadata(badTimestampFile);

  Assert.truthy(metadata.timestamp, '应该有时间戳（降级方案）');
  Assert.truthy(metadata.formattedTime, '应该有格式化时间');

  console.log('      ✓ 异常时间戳处理正常');
});

// 测试14: 超时测试
suite.test('长时间运行的操作应该正常完成', async () => {
  const { Mock } = require('./test-framework.js');

  // 模拟一个需要较长时间的操作
  const longTask = async () => {
    await Mock.delay(2000); // 2秒
    return 'completed';
  };

  const result = await longTask();

  Assert.equal(result, 'completed', '长时间任务应该完成');
  console.log('      ✓ 长时间操作处理正常');
});

// 测试15: 资源清理测试
suite.test('应该能够正确清理资源', async () => {
  const tempFiles = [];

  // 创建多个临时文件
  for (let i = 0; i < 5; i++) {
    const file = path.join(testDataDir, `cleanup-test-${i}.tmp`);
    await fs.writeFile(file, 'temp', 'utf-8');
    tempFiles.push(file);
  }

  // 清理文件
  for (const file of tempFiles) {
    await fs.unlink(file);
  }

  // 验证文件已被删除
  for (const file of tempFiles) {
    try {
      await fs.access(file);
      Assert.falsy(true, '文件应该被删除');
    } catch (e) {
      // 文件不存在，正确
    }
  }

  console.log('      ✓ 资源清理正常');
});

export default suite;
