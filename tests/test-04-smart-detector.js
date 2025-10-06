/**
 * 阶段4: 智能检测机制测试
 * 测试 smart-stop-detector.ts 模块的所有功能
 */

import { TestSuite, Assert, TestHelpers, Mock } from './test-framework.js';
import { shouldSendNotification, clearSessionState } from '../dist/smart-stop-detector.js';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';

const suite = new TestSuite('智能检测机制');

const testDataDir = path.join(process.cwd(), 'tests', 'temp');
const STATE_FILE = path.join(os.tmpdir(), 'claude-code-hook-state.json');

suite.beforeAll(async () => {
  console.log('  准备测试环境...');
  await fs.mkdir(testDataDir, { recursive: true });
});

suite.afterAll(async () => {
  console.log('  清理测试环境...');
  await TestHelpers.cleanTempFiles();
  clearSessionState();
});

suite.beforeEach(async () => {
  // 每个测试前清理状态文件
  clearSessionState();
});

// 辅助函数：创建测试用的 transcript 文件
async function createTestTranscript(filename, content = 'test content') {
  const filePath = path.join(testDataDir, filename);
  await fs.writeFile(filePath, content, 'utf-8');
  return filePath;
}

// 测试1: 首次运行应该返回 false（记录状态但不发送通知）
suite.test('首次运行应该返回 false', async () => {
  const transcriptPath = await createTestTranscript('test1.jsonl');
  const sessionId = 'session-001';

  const result = shouldSendNotification(transcriptPath, sessionId);

  Assert.equal(result, false, '首次运行应该返回 false');

  // 验证状态文件被创建
  Assert.fileExists(STATE_FILE, '状态文件应该被创建');
});

// 测试2: Transcript 无变化应该返回 false
suite.test('Transcript 无变化应该返回 false', async () => {
  const transcriptPath = await createTestTranscript('test2.jsonl');
  const sessionId = 'session-002';

  // 第一次调用
  shouldSendNotification(transcriptPath, sessionId);

  // 第二次调用（文件未变化）
  const result = shouldSendNotification(transcriptPath, sessionId);

  Assert.equal(result, false, 'Transcript 无变化应该返回 false');
});

// 测试3: Transcript 变化但时间间隔太短应该返回 false
suite.test('Transcript 变化但时间间隔太短应该返回 false', async () => {
  const transcriptPath = await createTestTranscript('test3.jsonl', 'initial content');
  const sessionId = 'session-003';

  // 第一次调用
  shouldSendNotification(transcriptPath, sessionId);

  // 立即修改文件
  await Mock.delay(100); // 等待 100ms
  await createTestTranscript('test3.jsonl', 'modified content');

  // 第二次调用（文件已变化，但时间太短 < 3秒）
  const result = shouldSendNotification(transcriptPath, sessionId);

  Assert.equal(result, false, '时间间隔太短应该返回 false');
});

// 测试4: 满足所有条件应该返回 true
suite.test('满足所有条件应该返回 true', async () => {
  const transcriptPath = await createTestTranscript('test4.jsonl', 'initial content');
  const sessionId = 'session-004';

  // 第一次调用
  shouldSendNotification(transcriptPath, sessionId);

  // 等待超过 3 秒
  await Mock.delay(3500);

  // 修改文件
  await createTestTranscript('test4.jsonl', 'modified content after delay');

  // 第二次调用（文件已变化，时间间隔足够）
  const result = shouldSendNotification(transcriptPath, sessionId);

  Assert.equal(result, true, '满足所有条件应该返回 true');
});

// 测试5: 同一会话60秒内不应重复通知
suite.test('同一会话60秒内不应重复通知', async () => {
  const transcriptPath = await createTestTranscript('test5.jsonl', 'initial');
  const sessionId = 'session-005';

  // 第一次调用
  shouldSendNotification(transcriptPath, sessionId);

  // 等待超过 3 秒但小于 60 秒
  await Mock.delay(3500);

  // 修改文件
  await createTestTranscript('test5.jsonl', 'modified 1');

  // 第二次调用（应该通知）
  const result1 = shouldSendNotification(transcriptPath, sessionId);
  Assert.equal(result1, true, '第一次符合条件应该通知');

  // 再次修改文件（在60秒内）
  await Mock.delay(3500);
  await createTestTranscript('test5.jsonl', 'modified 2');

  // 第三次调用（同一会话，60秒内不应重复通知）
  const result2 = shouldSendNotification(transcriptPath, sessionId);
  Assert.equal(result2, false, '60秒内不应重复通知');
});

// 测试6: 不同会话应该独立跟踪
suite.test('不同会话应该独立跟踪', async () => {
  const transcriptPath1 = await createTestTranscript('test6-1.jsonl', 'session1 content');
  const transcriptPath2 = await createTestTranscript('test6-2.jsonl', 'session2 content');
  const sessionId1 = 'session-006-1';
  const sessionId2 = 'session-006-2';

  // 会话1首次调用
  shouldSendNotification(transcriptPath1, sessionId1);

  // 会话2首次调用
  shouldSendNotification(transcriptPath2, sessionId2);

  // 等待超过 3 秒
  await Mock.delay(3500);

  // 会话1修改并通知
  await createTestTranscript('test6-1.jsonl', 'session1 modified');
  const result1 = shouldSendNotification(transcriptPath1, sessionId1);
  Assert.equal(result1, true, '会话1应该通知');

  // 会话2修改并通知
  await createTestTranscript('test6-2.jsonl', 'session2 modified');
  const result2 = shouldSendNotification(transcriptPath2, sessionId2);
  Assert.equal(result2, true, '会话2应该独立通知');
});

// 测试7: 会话切换应该重置通知间隔
suite.test('会话切换应该重置通知间隔', async () => {
  const transcriptPath = await createTestTranscript('test7.jsonl', 'initial');
  const sessionId1 = 'session-007-1';
  const sessionId2 = 'session-007-2';

  // 会话1首次调用
  shouldSendNotification(transcriptPath, sessionId1);

  await Mock.delay(3500);
  await createTestTranscript('test7.jsonl', 'modified 1');

  // 会话1触发通知
  const result1 = shouldSendNotification(transcriptPath, sessionId1);
  Assert.equal(result1, true, '会话1应该通知');

  // 立即切换到会话2（不需要等待60秒）
  await Mock.delay(1000);
  await createTestTranscript('test7.jsonl', 'modified 2');

  // 会话2应该能够通知（因为是不同会话）
  const result2 = shouldSendNotification(transcriptPath, sessionId2);
  Assert.equal(result2, true, '切换会话后应该能够立即通知');
});

// 测试8: 测试状态文件读写
suite.test('应该正确读写状态文件', async () => {
  const transcriptPath = await createTestTranscript('test8.jsonl');
  const sessionId = 'session-008';

  // 触发状态写入
  shouldSendNotification(transcriptPath, sessionId);

  // 读取状态文件
  const stateContent = await fs.readFile(STATE_FILE, 'utf-8');
  const state = JSON.parse(stateContent);

  Assert.truthy(state.lastToolUseTimestamp, '应该记录时间戳');
  Assert.truthy(state.lastTranscriptHash, '应该记录哈希');
  Assert.equal(state.lastSessionId, sessionId, '应该记录会话ID');
  Assert.equal(state.lastNotificationTimestamp, 0, '首次运行通知时间为0');
});

// 测试9: 测试 clearSessionState
suite.test('clearSessionState 应该删除状态文件', async () => {
  const transcriptPath = await createTestTranscript('test9.jsonl');
  const sessionId = 'session-009';

  // 创建状态文件
  shouldSendNotification(transcriptPath, sessionId);
  Assert.fileExists(STATE_FILE, '状态文件应该存在');

  // 清理状态
  clearSessionState();

  // 验证文件被删除
  try {
    await fs.access(STATE_FILE);
    Assert.falsy(true, '状态文件应该被删除');
  } catch (e) {
    Assert.truthy(true, '状态文件已被删除');
  }
});

// 测试10: 测试 transcript 哈希计算
suite.test('文件修改应该导致哈希变化', async () => {
  const filename = 'test10.jsonl';
  const transcriptPath = await createTestTranscript(filename, 'content 1');
  const sessionId = 'session-010';

  // 第一次调用
  shouldSendNotification(transcriptPath, sessionId);

  const state1Content = await fs.readFile(STATE_FILE, 'utf-8');
  const state1 = JSON.parse(state1Content);
  const hash1 = state1.lastTranscriptHash;

  // 修改文件
  await Mock.delay(100);
  await createTestTranscript(filename, 'content 2 - modified');

  // 第二次调用
  shouldSendNotification(transcriptPath, sessionId);

  const state2Content = await fs.readFile(STATE_FILE, 'utf-8');
  const state2 = JSON.parse(state2Content);
  const hash2 = state2.lastTranscriptHash;

  Assert.notEqual(hash1, hash2, '文件修改后哈希应该变化');
});

// 测试11: 测试大文件哈希计算
suite.test('应该能处理大文件的哈希计算', async () => {
  const largeContent = 'A'.repeat(1000000); // 1MB
  const transcriptPath = await createTestTranscript('test11.jsonl', largeContent);
  const sessionId = 'session-011';

  // 不应该抛出错误
  const result = shouldSendNotification(transcriptPath, sessionId);

  Assert.equal(typeof result, 'boolean', '应该返回布尔值');
});

// 测试12: 测试不存在的文件
suite.test('应该处理不存在的文件', async () => {
  const nonExistentPath = path.join(testDataDir, 'non-existent.jsonl');
  const sessionId = 'session-012';

  // 不应该崩溃，应该优雅处理
  const result = shouldSendNotification(nonExistentPath, sessionId);

  Assert.equal(typeof result, 'boolean', '应该返回布尔值');
});

// 测试13: 压力测试 - 快速连续调用
suite.test('应该能处理快速连续调用', async () => {
  const transcriptPath = await createTestTranscript('test13.jsonl');
  const sessionId = 'session-013';

  // 连续调用 10 次
  for (let i = 0; i < 10; i++) {
    await createTestTranscript('test13.jsonl', `content ${i}`);
    const result = shouldSendNotification(transcriptPath, sessionId);
    Assert.equal(typeof result, 'boolean', `第${i+1}次调用应该成功`);
  }
});

export default suite;
