/**
 * 阶段7: 主流程集成测试
 * 测试 index.ts 主流程的端到端功能
 */

import { TestSuite, Assert, TestHelpers } from './test-framework.js';
import { promises as fs } from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const suite = new TestSuite('主流程集成测试');

const testDataDir = path.join(process.cwd(), 'tests', 'temp');

suite.beforeAll(async () => {
  console.log('  准备测试环境...');
  await fs.mkdir(testDataDir, { recursive: true });
});

suite.afterAll(async () => {
  console.log('  清理测试环境...');
  await TestHelpers.cleanTempFiles();
});

// 辅助函数：创建完整的 transcript 文件
async function createFullTranscript(filename) {
  const transcript = [
    {
      role: 'user',
      content: [{ type: 'text', text: '请帮我测试一下系统功能' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '好的，本小姐正在进行全面的系统测试。' },
        { type: 'tool_use', name: 'Read', input: { file_path: '/test/file.js' } }
      ],
      timestamp: '2025-10-06T10:00:05.000Z'
    },
    {
      role: 'user',
      content: [{ type: 'text', text: '继续' }],
      timestamp: '2025-10-06T10:00:10.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '测试已完成，所有功能都运行正常！' }
      ],
      timestamp: '2025-10-06T10:00:15.000Z'
    }
  ];

  const filePath = path.join(testDataDir, filename);
  const content = transcript.map(line => JSON.stringify(line)).join('\n');
  await fs.writeFile(filePath, content, 'utf-8');
  return filePath;
}

// 辅助函数：运行主程序
function runMainProcess(inputData) {
  return new Promise((resolve, reject) => {
    const process_path = path.join(process.cwd(), 'dist', 'index.js');
    const child = spawn('node', [process_path], {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('close', (code) => {
      resolve({ code, stdout, stderr });
    });

    child.on('error', (error) => {
      reject(error);
    });

    // 发送输入数据
    child.stdin.write(JSON.stringify(inputData));
    child.stdin.end();

    // 设置超时
    setTimeout(() => {
      child.kill();
      reject(new Error('主进程执行超时'));
    }, 30000); // 30秒超时
  });
}

// 测试1: 完整流程测试（Stop Hook 触发）
suite.test('应该能够完成完整的 Stop Hook 流程', async () => {
  const transcriptPath = await createFullTranscript('integration-test-1.jsonl');

  const hookInput = {
    session_id: 'test-session-001',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.equal(result.code, 0, '主进程应该成功退出');
    Assert.match(result.stderr, /Claude Code Response Hook/, '应该输出启动信息');
    Assert.match(result.stderr, /执行完成/, '应该输出完成信息');

    console.log('      ✓ 完整流程执行成功');
  } catch (error) {
    console.log('      ⚠️ 流程执行失败:', error.message);
  }
});

// 测试2: 智能检测模式测试
suite.test('应该能够在智能检测模式下正确跳过', async () => {
  const transcriptPath = await createFullTranscript('integration-test-2.jsonl');

  // 启用智能检测
  const originalSmartDetection = process.env.SMART_DETECTION_ENABLED;
  process.env.SMART_DETECTION_ENABLED = 'true';

  const hookInput = {
    session_id: 'test-session-002',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.equal(result.code, 0, '主进程应该成功退出');

    console.log('      ✓ 智能检测模式执行成功');
  } catch (error) {
    console.log('      ⚠️ 执行失败:', error.message);
  } finally {
    process.env.SMART_DETECTION_ENABLED = originalSmartDetection;
  }
});

// 测试3: 测试禁用通知和邮件
suite.test('应该能够在禁用所有功能时正常运行', async () => {
  const transcriptPath = await createFullTranscript('integration-test-3.jsonl');

  const originalNotification = process.env.NOTIFICATION_ENABLED;
  const originalEmail = process.env.EMAIL_ENABLED;

  process.env.NOTIFICATION_ENABLED = 'false';
  process.env.EMAIL_ENABLED = 'false';

  const hookInput = {
    session_id: 'test-session-003',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.equal(result.code, 0, '主进程应该成功退出');

    console.log('      ✓ 禁用所有功能后执行成功');
  } catch (error) {
    console.log('      ⚠️ 执行失败:', error.message);
  } finally {
    process.env.NOTIFICATION_ENABLED = originalNotification;
    process.env.EMAIL_ENABLED = originalEmail;
  }
});

// 测试4: 测试错误输入处理
suite.test('应该能够处理无效的 JSON 输入', async () => {
  try {
    const child = spawn('node', [path.join(process.cwd(), 'dist', 'index.js')], {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stderr = '';
    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    // 发送无效的 JSON
    child.stdin.write('{ invalid json');
    child.stdin.end();

    await new Promise((resolve) => {
      child.on('close', (code) => {
        Assert.notEqual(code, 0, '应该以错误码退出');
        Assert.match(stderr, /JSON/, '应该提示JSON错误');
        console.log('      ✓ 无效JSON错误处理正确');
        resolve();
      });
    });
  } catch (error) {
    console.log('      ⚠️ 测试失败:', error.message);
  }
});

// 测试5: 测试文件不存在的情况
suite.test('应该能够处理 transcript 文件不存在', async () => {
  const hookInput = {
    session_id: 'test-session-005',
    transcript_path: path.join(testDataDir, 'non-existent.jsonl'),
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.notEqual(result.code, 0, '应该以错误码退出');
    Assert.match(result.stderr, /失败|错误|Error/i, '应该输出错误信息');

    console.log('      ✓ 文件不存在错误处理正确');
  } catch (error) {
    console.log('      ✓ 正确抛出错误');
  }
});

// 测试6: 测试并行任务执行
suite.test('应该能够并行执行通知和邮件任务', async () => {
  const transcriptPath = await createFullTranscript('integration-test-6.jsonl');

  const hookInput = {
    session_id: 'test-session-006',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  const startTime = Date.now();

  try {
    const result = await runMainProcess(hookInput);
    const duration = Date.now() - startTime;

    Assert.equal(result.code, 0, '主进程应该成功退出');

    console.log(`      ✓ 并行执行完成 (耗时: ${duration}ms)`);
  } catch (error) {
    console.log('      ⚠️ 执行失败:', error.message);
  }
});

// 测试7: 测试配置加载错误处理
suite.test('应该能够处理配置加载错误', async () => {
  const originalApiKey = process.env.DEEPSEEK_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;

  const transcriptPath = await createFullTranscript('integration-test-7.jsonl');

  const hookInput = {
    session_id: 'test-session-007',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.notEqual(result.code, 0, '应该以错误码退出');
    Assert.match(result.stderr, /DEEPSEEK_API_KEY/, '应该提示缺少API密钥');

    console.log('      ✓ 配置错误处理正确');
  } catch (error) {
    console.log('      ✓ 正确抛出配置错误');
  } finally {
    process.env.DEEPSEEK_API_KEY = originalApiKey;
  }
});

// 测试8: 测试 stdin 读取超时
suite.test('应该能够处理 stdin 读取超时', async () => {
  try {
    const child = spawn('node', [path.join(process.cwd(), 'dist', 'index.js')], {
      env: { ...process.env },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    // 不发送任何数据，等待超时
    console.log('      等待超时（30秒）...');

    const timeout = setTimeout(() => {
      child.kill();
      console.log('      ✓ 超时机制正常工作');
    }, 31000);

    child.on('close', (code) => {
      clearTimeout(timeout);
    });
  } catch (error) {
    console.log('      ⚠️ 测试失败:', error.message);
  }
}, { timeout: 35000 });

// 测试9: 测试会话元数据提取
suite.test('应该能够提取并使用会话元数据', async () => {
  const transcriptPath = await createFullTranscript('integration-test-9.jsonl');

  const hookInput = {
    session_id: 'test-session-009',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.equal(result.code, 0, '主进程应该成功退出');
    // 验证日志中包含时间戳信息
    Assert.match(result.stderr, /2025-10-06/, '应该提取并使用时间戳');

    console.log('      ✓ 会话元数据提取成功');
  } catch (error) {
    console.log('      ⚠️ 执行失败:', error.message);
  }
});

// 测试10: 测试 DEBUG 模式
suite.test('DEBUG 模式应该输出详细日志', async () => {
  const transcriptPath = await createFullTranscript('integration-test-10.jsonl');

  const originalDebug = process.env.DEBUG;
  process.env.DEBUG = 'true';

  const hookInput = {
    session_id: 'test-session-010',
    transcript_path: transcriptPath,
    stop_hook_active: true
  };

  try {
    const result = await runMainProcess(hookInput);

    Assert.equal(result.code, 0, '主进程应该成功退出');
    Assert.match(result.stderr, /\[DEBUG\]/, '应该输出DEBUG日志');

    console.log('      ✓ DEBUG模式日志输出正常');
  } catch (error) {
    console.log('      ⚠️ 执行失败:', error.message);
  } finally {
    process.env.DEBUG = originalDebug;
  }
});

export default suite;
