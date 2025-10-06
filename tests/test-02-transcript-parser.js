/**
 * 阶段2: Transcript 解析功能测试
 * 测试 transcript-parser.ts 模块的所有功能
 */

import { TestSuite, Assert, TestHelpers } from './test-framework.js';
import { parseTranscript, extractSessionMetadata } from '../dist/transcript-parser.js';
import { promises as fs } from 'fs';
import path from 'path';

const suite = new TestSuite('Transcript 解析功能');

// 测试数据目录
const testDataDir = path.join(process.cwd(), 'tests', 'temp');

suite.beforeAll(async () => {
  console.log('  准备测试数据...');
  await fs.mkdir(testDataDir, { recursive: true });
});

suite.afterAll(async () => {
  console.log('  清理测试数据...');
  await TestHelpers.cleanTempFiles();
});

// 辅助函数：创建测试用的 transcript 文件
async function createTranscriptFile(filename, lines) {
  const filePath = path.join(testDataDir, filename);
  const content = lines.map(line => JSON.stringify(line)).join('\n');
  await fs.writeFile(filePath, content, 'utf-8');
  return filePath;
}

// 测试1: 解析包含简单文本的 assistant 消息
suite.test('应该正确提取包含文本的 assistant 消息', async () => {
  const transcriptPath = await createTranscriptFile('test-simple.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '这是 Claude 的回复，包含了一些有用的信息。' }
      ],
      timestamp: '2025-10-06T10:00:05.000Z'
    }
  ]);

  const result = await parseTranscript(transcriptPath);

  Assert.equal(result, '这是 Claude 的回复，包含了一些有用的信息。');
});

// 测试2: 解析包含多个文本块的 assistant 消息
suite.test('应该合并多个文本块', async () => {
  const transcriptPath = await createTranscriptFile('test-multi-text.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '第一段文本。' },
        { type: 'text', text: '第二段文本。' },
        { type: 'text', text: '第三段文本。' }
      ],
      timestamp: '2025-10-06T10:00:05.000Z'
    }
  ]);

  const result = await parseTranscript(transcriptPath);

  Assert.equal(result, '第一段文本。\n第二段文本。\n第三段文本。');
});

// 测试3: 跳过纯工具调用的 assistant 消息
suite.test('应该跳过纯工具调用的消息并向前查找', async () => {
  const transcriptPath = await createTranscriptFile('test-skip-tool-use.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '这是之前的回复，包含文本。' }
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
        {
          type: 'tool_use',
          name: 'Read',
          input: { file_path: '/test/file.js' }
        }
      ],
      timestamp: '2025-10-06T10:00:15.000Z'
    }
  ]);

  const result = await parseTranscript(transcriptPath);

  Assert.equal(result, '这是之前的回复，包含文本。');
});

// 测试4: 解析混合内容（文本 + 工具调用）
suite.test('应该提取混合内容中的文本部分', async () => {
  const transcriptPath = await createTranscriptFile('test-mixed.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '让我帮你查看文件。' },
        {
          type: 'tool_use',
          name: 'Read',
          input: { file_path: '/test/file.js' }
        },
        { type: 'text', text: '文件内容如下...' }
      ],
      timestamp: '2025-10-06T10:00:05.000Z'
    }
  ]);

  const result = await parseTranscript(transcriptPath);

  Assert.equal(result, '让我帮你查看文件。\n文件内容如下...');
});

// 测试5: 处理没有 assistant 消息的情况
suite.test('应该在没有 assistant 消息时抛出错误', async () => {
  const transcriptPath = await createTranscriptFile('test-no-assistant.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    }
  ]);

  await Assert.throwsAsync(
    async () => await parseTranscript(transcriptPath),
    Error,
    '应该抛出未找到 assistant 消息的错误'
  );
});

// 测试6: 处理所有 assistant 消息都只有工具调用的情况
suite.test('应该在所有消息都是纯工具调用时抛出错误', async () => {
  const transcriptPath = await createTranscriptFile('test-all-tool-use.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        {
          type: 'tool_use',
          name: 'Read',
          input: { file_path: '/test/file.js' }
        }
      ],
      timestamp: '2025-10-06T10:00:05.000Z'
    },
    {
      role: 'assistant',
      content: [
        {
          type: 'tool_use',
          name: 'Write',
          input: { file_path: '/test/file.js', content: 'test' }
        }
      ],
      timestamp: '2025-10-06T10:00:10.000Z'
    }
  ]);

  await Assert.throwsAsync(
    async () => await parseTranscript(transcriptPath),
    Error,
    '应该抛出未找到包含文本内容的错误'
  );
});

// 测试7: 提取会话元数据
suite.test('应该正确提取会话元数据', async () => {
  const transcriptPath = await createTranscriptFile('test-metadata.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '用户问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '这是回复。' }
      ],
      timestamp: '2025-10-06T10:00:05.000Z'
    }
  ]);

  const metadata = await extractSessionMetadata(transcriptPath);

  Assert.truthy(metadata.timestamp);
  Assert.truthy(metadata.formattedTime);
  Assert.match(metadata.formattedTime, /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
});

// 测试8: 从最后一条 assistant 消息提取时间戳
suite.test('应该从最后一条 assistant 消息提取时间戳', async () => {
  const transcriptPath = await createTranscriptFile('test-timestamp.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '问题1' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [{ type: 'text', text: '回复1' }],
      timestamp: '2025-10-06T10:00:05.000Z'
    },
    {
      role: 'user',
      content: [{ type: 'text', text: '问题2' }],
      timestamp: '2025-10-06T10:00:10.000Z'
    },
    {
      role: 'assistant',
      content: [{ type: 'text', text: '回复2' }],
      timestamp: '2025-10-06T10:00:15.000Z'
    }
  ]);

  const metadata = await extractSessionMetadata(transcriptPath);

  // 应该使用最后一条 assistant 消息的时间戳
  Assert.match(metadata.timestamp, /2025-10-06T10:00:15/);
});

// 测试9: 处理空文件
suite.test('应该在文件为空时抛出错误', async () => {
  const transcriptPath = await createTranscriptFile('test-empty.jsonl', []);

  await Assert.throwsAsync(
    async () => await parseTranscript(transcriptPath),
    Error,
    '应该抛出文件为空的错误'
  );
});

// 测试10: 处理损坏的 JSON 格式
suite.test('应该在 JSON 格式损坏时抛出错误', async () => {
  const filePath = path.join(testDataDir, 'test-malformed.jsonl');
  await fs.writeFile(filePath, '{ invalid json\n{ more invalid', 'utf-8');

  await Assert.throwsAsync(
    async () => await parseTranscript(filePath),
    Error,
    '应该抛出 JSON 解析错误'
  );
});

// 测试11: 处理文件不存在
suite.test('应该在文件不存在时抛出错误', async () => {
  const nonExistentPath = path.join(testDataDir, 'non-existent.jsonl');

  await Assert.throwsAsync(
    async () => await parseTranscript(nonExistentPath),
    Error,
    '应该抛出文件不存在的错误'
  );
});

// 测试12: 处理超长文本
suite.test('应该正确处理超长文本', async () => {
  const longText = 'A'.repeat(100000); // 100KB 文本
  const transcriptPath = await createTranscriptFile('test-long-text.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [{ type: 'text', text: longText }],
      timestamp: '2025-10-06T10:00:05.000Z'
    }
  ]);

  const result = await parseTranscript(transcriptPath);

  Assert.equal(result.length, 100000);
  Assert.equal(result, longText);
});

// 测试13: 处理特殊字符和 Unicode
suite.test('应该正确处理特殊字符和 Unicode', async () => {
  const specialText = '这是中文 🎉 emoji、特殊符号 & < > " \' 和换行\n制表符\t';
  const transcriptPath = await createTranscriptFile('test-special-chars.jsonl', [
    {
      role: 'user',
      content: [{ type: 'text', text: '问题' }],
      timestamp: '2025-10-06T10:00:00.000Z'
    },
    {
      role: 'assistant',
      content: [{ type: 'text', text: specialText }],
      timestamp: '2025-10-06T10:00:05.000Z'
    }
  ]);

  const result = await parseTranscript(transcriptPath);

  Assert.equal(result, specialText);
});

export default suite;
