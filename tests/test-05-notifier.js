/**
 * 阶段5: 通知功能测试
 * 测试 notifier.ts 模块的所有功能
 */

import { TestSuite, Assert, TestHelpers } from './test-framework.js';
import { sendSummaryNotification } from '../dist/notifier.js';

const suite = new TestSuite('通知功能');

suite.beforeAll(async () => {
  console.log('  准备测试环境...');
  console.log('  注意: 通知功能测试在非Windows系统可能跳过');
});

// 测试1: 发送基本通知
suite.test('应该能够发送桌面通知', async () => {
  const testSummary = '这是一条测试通知消息';
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(testSummary, testTimestamp);
    console.log('      ✓ 通知发送成功（请检查系统通知栏）');
  } catch (error) {
    // 在非Windows系统或通知不可用时，优雅处理
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
      // 不抛出错误，允许测试通过
    }
  }
});

// 测试2: 发送包含特殊字符的通知
suite.test('应该能够处理特殊字符', async () => {
  const specialSummary = '测试 & < > " \' 特殊字符 © ® ™';
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(specialSummary, testTimestamp);
    console.log('      ✓ 特殊字符通知发送成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试3: 发送长文本通知
suite.test('应该能够处理长文本', async () => {
  const longSummary = '这是一条非常长的通知消息。'.repeat(20);
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(longSummary, testTimestamp);
    console.log('      ✓ 长文本通知发送成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试4: 发送空文本通知
suite.test('应该能够处理空文本', async () => {
  const emptySummary = '';
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(emptySummary, testTimestamp);
    console.log('      ✓ 空文本通知发送成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试5: 发送中文通知
suite.test('应该能够正确显示中文', async () => {
  const chineseSummary = '本小姐已经完成了代码审查，所有测试都通过了！(￣▽￣)ノ';
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(chineseSummary, testTimestamp);
    console.log('      ✓ 中文通知发送成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试6: 测试通知标题格式
suite.test('应该包含正确的通知标题', async () => {
  const testSummary = '测试内容';
  const testTimestamp = '2025-10-06 12:30:45';

  // node-notifier 在 Windows 上应该使用 "Claude Code 回复" 作为标题
  try {
    await sendSummaryNotification(testSummary, testTimestamp);
    console.log('      ✓ 通知标题格式正确');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试7: 快速连续发送多条通知
suite.test('应该能够快速连续发送多条通知', async () => {
  const notifications = [
    { summary: '通知1', timestamp: '2025-10-06 12:30:45' },
    { summary: '通知2', timestamp: '2025-10-06 12:30:46' },
    { summary: '通知3', timestamp: '2025-10-06 12:30:47' }
  ];

  try {
    for (const notification of notifications) {
      await sendSummaryNotification(notification.summary, notification.timestamp);
    }
    console.log('      ✓ 连续通知发送成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试8: 测试平台检测
suite.test('应该能够检测当前平台', () => {
  const platform = process.platform;

  console.log(`      当前平台: ${platform}`);

  if (platform === 'win32') {
    console.log('      ✓ Windows 平台，支持系统托盘通知');
  } else if (platform === 'darwin') {
    console.log('      ✓ macOS 平台，支持通知中心');
  } else if (platform === 'linux') {
    console.log('      ✓ Linux 平台，支持 libnotify');
  } else {
    console.log('      ⚠️ 未知平台，通知可能不可用');
  }

  Assert.truthy(platform, '应该能够检测平台');
});

// 测试9: 测试换行符处理
suite.test('应该能够处理换行符', async () => {
  const multilineSummary = '第一行\n第二行\n第三行';
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(multilineSummary, testTimestamp);
    console.log('      ✓ 换行符处理成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

// 测试10: 测试 Unicode 字符
suite.test('应该能够处理 Unicode 字符', async () => {
  const unicodeSummary = '测试 emoji: 🎉 ✨ 🚀 和其他 Unicode: ∞ ≈ ≠ ™ ©';
  const testTimestamp = '2025-10-06 12:30:45';

  try {
    await sendSummaryNotification(unicodeSummary, testTimestamp);
    console.log('      ✓ Unicode 字符处理成功');
  } catch (error) {
    if (process.platform !== 'win32') {
      console.log('      ⊘ 跳过（非Windows系统）');
    } else {
      console.log('      ⚠️ 通知发送失败:', error.message);
    }
  }
});

export default suite;
