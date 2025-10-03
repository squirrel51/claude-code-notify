import { readFile } from 'fs/promises';
import { debugLog } from './config.js';

/**
 * Transcript条目类型
 */
interface TranscriptEntry {
  type: 'user' | 'assistant' | 'summary' | 'system';
  message?: {
    role: string;
    content: ContentItem[] | string;
  };
  timestamp?: string;
  [key: string]: any;
}

/**
 * 内容项类型
 */
interface ContentItem {
  type: string;
  text?: string;
  thinking?: string;
  [key: string]: any;
}

/**
 * 从消息中提取文本内容
 * @param message 消息对象
 * @returns 提取的文本内容
 */
function extractTextContent(message: { content: ContentItem[] | string }): string {
  const { content } = message;

  // 如果content是字符串，直接返回
  if (typeof content === 'string') {
    return content;
  }

  // 如果content是数组，提取所有type为'text'的内容
  if (Array.isArray(content)) {
    const textItems = content
      .filter(item => item.type === 'text' && item.text)
      .map(item => item.text!)
      .join('\n\n');

    return textItems;
  }

  return '';
}

/**
 * 解析transcript JSONL文件，提取最后一条assistant回复的文本内容
 * @param transcriptPath transcript文件路径
 * @returns 最后一条assistant回复的文本内容
 */
export async function parseTranscript(transcriptPath: string): Promise<string> {
  debugLog('开始解析transcript文件:', transcriptPath);

  try {
    // 读取文件内容
    const content = await readFile(transcriptPath, 'utf-8');
    const lines = content.trim().split('\n');

    debugLog(`读取到 ${lines.length} 行数据`);

    // 从后向前查找最后一条包含文本内容的assistant消息
    let lastAssistantMessage: TranscriptEntry | null = null;
    let foundText = '';

    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (!line) continue;

      try {
        const entry: TranscriptEntry = JSON.parse(line);

        if (entry.type === 'assistant' && entry.message) {
          // 尝试提取文本内容
          const text = extractTextContent(entry.message);

          if (text && text.trim().length > 0) {
            lastAssistantMessage = entry;
            foundText = text;
            debugLog('找到最后一条包含文本的assistant消息，索引:', i, '文本长度:', text.length);
            break;
          } else {
            debugLog(`跳过第 ${i} 行assistant消息（无文本内容，可能只包含tool_use）`);
          }
        }
      } catch (error) {
        debugLog(`解析第 ${i} 行JSON失败:`, error);
        continue;
      }
    }

    if (!lastAssistantMessage || !foundText) {
      throw new Error('未找到包含文本内容的assistant消息');
    }

    debugLog('成功提取文本内容，长度:', foundText.length);
    return foundText;

  } catch (error) {
    console.error('解析transcript失败:', error);
    throw error;
  }
}

/**
 * 从transcript中提取会话元数据
 * @param transcriptPath transcript文件路径
 * @returns 会话元数据
 */
export async function extractSessionMetadata(transcriptPath: string): Promise<{
  sessionId?: string;
  timestamp?: string;
}> {
  try {
    const content = await readFile(transcriptPath, 'utf-8');
    const lines = content.trim().split('\n').filter(line => line.trim().length > 0);

    if (lines.length === 0) {
      debugLog('Transcript 文件为空');
      return {};
    }

    // 读取第一行获取会话ID
    let sessionId: string | undefined;

    try {
      const firstEntry: TranscriptEntry = JSON.parse(lines[0]);
      sessionId = firstEntry.sessionId;
    } catch (error) {
      debugLog('解析第一行失败，无法获取 sessionId:', error);
      // sessionId 保持为 undefined
    }

    // 从后向前查找最后一条 assistant 消息的时间戳
    let lastTimestamp: string | undefined;

    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i].trim();
      if (!line) continue;

      try {
        const entry: TranscriptEntry = JSON.parse(line);

        // 查找最后一条 assistant 消息的时间戳
        if (entry.type === 'assistant' && entry.timestamp) {
          lastTimestamp = entry.timestamp;
          debugLog('找到最后一条 assistant 消息的时间戳:', lastTimestamp);
          break;
        }
      } catch (error) {
        continue;
      }
    }

    // 如果没有找到 assistant 消息的时间戳，使用当前时间
    if (!lastTimestamp) {
      lastTimestamp = new Date().toISOString();
      debugLog('未找到 assistant 时间戳，使用当前时间:', lastTimestamp);
    }

    return {
      sessionId,
      timestamp: lastTimestamp,
    };
  } catch (error) {
    debugLog('提取会话元数据失败:', error);
    return {};
  }
}
