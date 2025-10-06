import OpenAI from 'openai';
import { debugLog, loadConfig } from './config.js';

/**
 * 清理内容中的 emoji 和特殊字符
 * @param content 待清理的内容
 * @param format 摘要格式（决定是否保留结构化格式的特定符号）
 * @returns 清理后的内容
 */
function cleanContent(content: string, format: 'structured' | 'classic'): string {
  if (format === 'structured') {
    // 结构化格式：保留特定的格式符号
    return content
      // 移除 emoji（但保留 📋 U+1F4CB）
      .replace(/[\u{1F300}-\u{1F4CA}\u{1F4CC}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, '')
      // 移除颜文字 - 但不移除单独的箭头符号 →
      .replace(/[（(][^)）]*[￣ω＾°ﾟ▽_*;<>|/\\~`´•][^)）]*[)）]/g, '')
      // 移除其他颜文字符号，但保留 → (U+2192) 和 ✓ (U+2713)
      .replace(/[ノﾉ～〜┐┌━─｀´＾￣＿]/g, '')
      .trim();
  } else {
    // 经典格式：移除所有 emoji 和特殊符号
    return content
      // 移除 emoji (Unicode)
      .replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu, '')
      // 移除颜文字
      .replace(/[（(][^)）]*[￣ω＾°ﾟ▽_*;<>|/\\~`´•][^)）]*[)）]/g, '')
      .replace(/[ノﾉ～〜┐┌━─｀´＾￣＿→✓]/g, '')
      .trim();
  }
}

/**
 * 本地智能摘要算法 - 不依赖外部 API
 * @param content 原始回复内容
 * @param maxLength 最大字数限制
 * @param format 摘要格式
 * @returns 生成的摘要
 */
function generateLocalSummary(content: string, maxLength: number, format: 'structured' | 'classic'): string {
  debugLog('使用本地算法生成摘要，格式:', format);

  // 1. 清理内容：移除 markdown 标记、特殊字符
  let cleanedContent = content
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

  // 清理 emoji 和颜文字（根据格式保留特定符号）
  cleanedContent = cleanContent(cleanedContent, format);

  const lines = cleanedContent.split('\n').filter(line => line.trim().length > 0);

  // 边界情况：如果清理后没有内容
  if (lines.length === 0) {
    debugLog('本地算法：内容清理后为空，返回默认摘要');
    return format === 'structured'
      ? '📋 操作完成 | -\n→ 已完成操作\n✓ 完成'
      : '已完成操作';
  }

  // 根据格式生成不同的摘要
  if (format === 'structured') {
    return generateStructuredSummary(lines, cleanedContent, maxLength);
  } else {
    return generateClassicSummary(lines, cleanedContent, maxLength);
  }
}

/**
 * 生成结构化格式的摘要（方案一）
 */
function generateStructuredSummary(lines: string[], content: string, maxLength: number): string {
  debugLog('生成结构化格式摘要');

  // 任务类型关键词映射
  const taskTypeMap: { [key: string]: string } = {
    '代码': '代码分析',
    '文件': '文件操作',
    'git': 'Git操作',
    '提交': 'Git操作',
    '分支': 'Git操作',
    '调试': '调试',
    'bug': '调试',
    '错误': '调试',
    '修复': '修复',
    'fix': '修复',
    '重构': '重构',
    'refactor': '重构',
    '优化': '优化',
    '性能': '性能优化',
    '测试': '测试',
    'test': '测试',
    '配置': '配置',
    'config': '配置',
    '文档': '文档',
    'doc': '文档',
    '创建': '创建',
    '新建': '创建',
    '更新': '更新',
    '删除': '删除',
    '查询': '查询',
    '搜索': '查询',
  };

  // 1. 提取任务类型
  let taskType = '任务处理';
  for (const [keyword, type] of Object.entries(taskTypeMap)) {
    if (content.toLowerCase().includes(keyword)) {
      taskType = type;
      break;
    }
  }

  // 2. 提取主要对象（文件名、路径等）
  const fileNamePattern = /[\w\-]+\.(ts|js|tsx|jsx|json|md|txt|py|java|go|rs|cpp|c|h|css|scss|html|yml|yaml|xml|sql|sh)/gi;
  const fileMatches = content.match(fileNamePattern);
  const mainObject = fileMatches && fileMatches.length > 0
    ? fileMatches.slice(0, 2).join(', ')
    : '-';

  // 3. 提取核心操作（第一段或包含关键动词的句子）
  const actionKeywords = ['完成', '成功', '修复', '实现', '创建', '更新', '优化', '解决', '添加', '移除', '重构'];
  let coreAction = lines[0] || '已处理';

  for (const line of lines) {
    if (actionKeywords.some(kw => line.includes(kw)) && line.length > coreAction.length && line.length < 100) {
      coreAction = line;
      break;
    }
  }

  // 限制核心操作的长度
  const maxCoreActionLength = Math.floor(maxLength * 0.6);
  if (coreAction.length > maxCoreActionLength) {
    coreAction = coreAction.substring(0, maxCoreActionLength) + '...';
  }

  // 4. 提取结果或待完成事项
  const completionKeywords = ['已完成', '完成', '成功', '已解决', '✓', '✅'];
  const pendingKeywords = ['待', '需要', '接下来', '下一步', '→'];

  let status = '完成';
  for (const line of lines.slice(-3)) {
    if (pendingKeywords.some(kw => line.includes(kw))) {
      status = `→ ${line.substring(0, 30)}`;
      break;
    } else if (completionKeywords.some(kw => line.includes(kw))) {
      status = `✓ ${line.substring(0, 30)}`;
      break;
    }
  }

  // 如果 status 太长，截断
  if (status.length > 40) {
    status = status.substring(0, 37) + '...';
  }

  // 组合结构化摘要
  const summary = `📋 ${taskType} | ${mainObject}\n→ ${coreAction}\n${status}`;

  debugLog('结构化摘要生成完成');
  return summary;
}

/**
 * 生成经典格式的摘要
 */
function generateClassicSummary(lines: string[], content: string, maxLength: number): string {
  debugLog('生成经典格式摘要');

  const keywords = ['完成', '成功', '修复', '实现', '创建', '更新', '优化', '问题', '解决'];

  let summary = '';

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

  // 智能截断到指定长度
  if (summary.length > maxLength) {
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

  // 最终清理
  summary = summary
    .replace(/^[\s\-\*•]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  debugLog('经典摘要生成完成，长度:', summary.length);
  return summary;
}

/**
 * 使用 DeepSeek API 生成回复内容的摘要
 * @param content 原始回复内容
 * @param maxLength 最大字数限制
 * @returns 生成的摘要
 */
export async function generateSummary(content: string, maxLength?: number): Promise<string> {
  const config = loadConfig();
  const summaryMaxLength = maxLength || config.summaryMaxLength;
  const format = config.summaryFormat;

  debugLog('开始生成摘要，原文长度:', content.length, '目标摘要长度:', summaryMaxLength, '格式:', format);

  // 初始化 DeepSeek API 客户端（使用 OpenAI SDK）
  const openai = new OpenAI({
    baseURL: config.deepseekApiBaseUrl,
    apiKey: config.deepseekApiKey,
  });

  // 设置超时：5秒内如果API没响应，使用本地算法
  const apiTimeout = 5000;
  const apiPromise = (async () => {
    let prompt: string;

    if (format === 'structured') {
      // 结构化格式提示词
      prompt = `请为以下 Claude Code 的 AI 回复内容生成一份结构化的中文摘要，严格按照以下格式输出：

**格式要求：**
📋 [任务类型] | [主要对象]
→ [核心操作摘要]
✓ [关键结果] / → [待完成事项]

**说明：**
1. 第一行：任务类型（如：代码分析、文件操作、Git操作、调试、重构等）+ 主要对象（文件名、模块名等）
2. 第二行：核心操作的简明描述（限${Math.floor(summaryMaxLength * 0.6)}字以内）
3. 第三行：如果已完成使用"✓"，如果有待办事项使用"→"

**示例1（已完成）：**
📋 代码分析 | payment.ts
→ 排查订单支付流程异常，定位到第127行空指针问题
✓ 已修复并添加错误处理

**示例2（有待办）：**
📋 Git操作 | feature/user-auth
→ 审查3个提交记录，发现配置文件冲突
→ 待解决：合并main分支前需处理冲突

**重要提示：**
- 必须使用指定的 emoji 符号（📋、→、✓）
- 总长度不超过 ${summaryMaxLength} 字
- 保持简洁专业，突出关键信息
- 不要添加任何前缀或后缀说明

回复内容：
${content}

请直接输出结构化摘要：`;
    } else {
      // 经典格式提示词（原有的）
      prompt = `请为以下Claude Code的AI回复内容生成一份简明扼要的中文摘要，字数限制在${summaryMaxLength}字以内。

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
    }

    const completion = await openai.chat.completions.create({
      model: config.deepseekModel,
      messages: [
        {
          role: 'system',
          content: '你是一个专业的文本摘要助手，擅长提取关键信息并生成简洁的摘要。'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 500,
      temperature: 0.3,
    });

    const summaryContent = completion.choices[0]?.message?.content;
    if (!summaryContent) {
      throw new Error('API返回的消息中没有文本内容');
    }

    return summaryContent;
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

    // 清理 API 返回的内容（根据格式保留特定符号）
    const cleanedSummary = cleanContent(summaryContent, format);

    // 检查清理后的内容是否为空
    if (!cleanedSummary || cleanedSummary.length === 0) {
      debugLog('API返回的内容清理后为空，使用本地算法');
      return generateLocalSummary(content, summaryMaxLength, format);
    }

    return cleanedSummary;

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    debugLog('API摘要生成失败，使用本地算法:', errorMessage);

    // 降级到本地算法
    return generateLocalSummary(content, summaryMaxLength, format);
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
