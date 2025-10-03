import { GoogleGenAI } from '@google/genai';
import { debugLog, loadConfig } from './config.js';

/**
 * 本地智能摘要算法 - 不依赖外部 API
 * @param content 原始回复内容
 * @param maxLength 最大字数限制
 * @returns 生成的摘要
 */
function generateLocalSummary(content: string, maxLength: number): string {
  debugLog('使用本地算法生成摘要');

  // 1. 清理内容：移除 emoji、颜文字、markdown 标记、特殊字符
  let cleanContent = content
    // 移除 emoji (Unicode)
    .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, '')
    // 移除颜文字 - 匹配括号内包含特殊符号的模式
    // 例如: (￣ω￣)ノ, (*ﾟoﾟ*; ), (￣▽￣)／, (￣_￣|||) 等
    .replace(/[（(][^)）]*[￣ω＾°ﾟ▽_*;<>|/\\~`´•][^)）]*[)）]/g, '')
    // 移除其他常见颜文字符号
    .replace(/[ノﾉ～〜┐┌━─｀´＾￣＿]/g, '')
    // 移除 markdown 标题标记
    .replace(/^#{1,6}\s+/gm, '')
    // 移除 markdown 粗体/斜体标记
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    // 移除代码块标记
    .replace(/```[\s\S]*?```/g, '[代码块]')
    .replace(/`([^`]+)`/g, '$1')
    // 移除链接
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // 移除多余空白
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  // 2. 提取关键内容
  const lines = cleanContent.split('\n').filter(line => line.trim().length > 0);

  // 边界情况：如果清理后没有内容
  if (lines.length === 0) {
    debugLog('本地算法：内容清理后为空，返回默认摘要');
    return '已完成操作';
  }

  // 提取策略优先级：
  // 1) 第一段（通常是总结）
  // 2) 包含"完成"、"成功"、"修复"等关键词的句子
  // 3) 列表项的第一项
  // 4) 前几行内容

  let summary = '';
  const keywords = ['完成', '成功', '修复', '实现', '创建', '更新', '优化', '问题', '解决'];

  // 策略1: 找第一段非空内容
  const firstParagraph = lines[0];
  if (firstParagraph && firstParagraph.length > 10) {
    summary = firstParagraph;
  }

  // 策略2: 如果第一段太短，寻找包含关键词的句子
  if (summary.length < 20) {
    for (const line of lines) {
      if (keywords.some(kw => line.includes(kw)) && line.length > summary.length) {
        summary = line;
        break;
      }
    }
  }

  // 策略3: 如果还是没有好的摘要，提取列表项
  if (summary.length < 20) {
    const listItems = lines.filter(line =>
      line.match(/^[\-\*\d\.]\s+/) ||
      line.match(/^[✓✅❌🔧📝🎯]/));

    if (listItems.length > 0) {
      summary = listItems.slice(0, 3).join('；');
    }
  }

  // 策略4: 兜底 - 使用前几行
  if (summary.length < 20) {
    summary = lines.slice(0, 3).join('。');
  }

  // 3. 智能截断到指定长度
  if (summary.length > maxLength) {
    // 在句号、分号、逗号处截断
    const punctuations = ['。', '；', '，', '、'];
    let cutPosition = maxLength;

    for (let i = maxLength - 1; i >= Math.max(0, maxLength - 30); i--) {
      if (punctuations.includes(summary[i])) {
        cutPosition = i + 1;
        break;
      }
    }

    summary = summary.substring(0, cutPosition);
    if (!summary.endsWith('...')) {
      summary += '...';
    }
  }

  // 4. 最终清理
  summary = summary
    .replace(/^[\s\-\*•]+/, '') // 移除开头的列表符号
    .replace(/\s+/g, ' ')        // 统一空格
    .trim();

  debugLog('本地摘要生成完成，长度:', summary.length);
  return summary;
}

/**
 * 使用 Gemini API 生成回复内容的摘要
 * @param content 原始回复内容
 * @param maxLength 最大字数限制
 * @returns 生成的摘要
 */
export async function generateSummary(content: string, maxLength?: number): Promise<string> {
  const config = loadConfig();
  const summaryMaxLength = maxLength || config.summaryMaxLength;

  debugLog('开始生成摘要，原文长度:', content.length, '目标摘要长度:', summaryMaxLength);

  // 初始化 Gemini API 客户端
  const ai = new GoogleGenAI({
    apiKey: config.geminiApiKey,
  });

  // 设置超时：5秒内如果API没响应，使用本地算法
  const apiTimeout = 5000;
  const apiPromise = (async () => {
    const prompt = `请为以下Claude Code的AI回复内容生成一份简明扼要的中文摘要，字数限制在${summaryMaxLength}字以内。

摘要应该：
1. 提取核心要点和关键操作
2. 使用简洁清晰的语言
3. 保持客观准确
4. 突出重要信息
5. 不要使用emoji、颜文字或特殊符号
6. 如果内容本身就很短（少于${summaryMaxLength * 2}字），可以适当简化但保留核心意思

回复内容：
${content}

请直接输出摘要内容，不要包含任何前缀或后缀说明。`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.0-flash-exp',
      contents: prompt,
      config: {
        maxOutputTokens: 500,
        temperature: 0.3,
      },
    });

    return response.text;
  })();

  const timeoutPromise = new Promise<string>((_, reject) => {
    setTimeout(() => reject(new Error('API调用超时')), apiTimeout);
  });

  try {
    const summaryContent = await Promise.race([apiPromise, timeoutPromise]);

    if (!summaryContent || typeof summaryContent !== 'string') {
      throw new Error('API返回的消息中没有文本内容');
    }

    debugLog('API摘要生成成功，长度:', summaryContent.length);

    // 清理 API 返回的内容（移除 emoji 和颜文字）
    const cleanedSummary = summaryContent
      // 移除 emoji (Unicode)
      .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, '')
      // 移除颜文字
      .replace(/[（(][^)）]*[￣ω＾°ﾟ▽_*;<>|/\\~`´•][^)）]*[)）]/g, '')
      .replace(/[ノﾉ～〜┐┌━─｀´＾￣＿]/g, '')
      .trim();

    // 检查清理后的内容是否为空
    if (!cleanedSummary || cleanedSummary.length === 0) {
      debugLog('API返回的内容清理后为空，使用本地算法');
      return generateLocalSummary(content, summaryMaxLength);
    }

    return cleanedSummary;

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    debugLog('API摘要生成失败，使用本地算法:', errorMessage);

    // 降级到本地算法
    return generateLocalSummary(content, summaryMaxLength);
  }
}

/**
 * 生成邮件主题
 * @param timestamp 时间戳
 * @returns 格式化的邮件主题
 */
export function generateEmailSubject(timestamp?: string): string {
  const date = timestamp ? new Date(timestamp) : new Date();
  const dateStr = date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `Claude Code 回复摘要 - ${dateStr}`;
}
