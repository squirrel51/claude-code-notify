#!/usr/bin/env node

import { loadConfig, debugLog } from './config.js';
import { parseTranscript, extractSessionMetadata } from './transcript-parser.js';
import { generateSummary, generateEmailSubject } from './summarizer.js';
import { sendSummaryNotification } from './notifier.js';
import { sendSummaryEmail } from './email-sender.js';
import { shouldSendNotification } from './smart-stop-detector.js';

/**
 * Stop钩子输入数据结构
 */
interface StopHookInput {
  session_id: string;
  transcript_path: string;
  stop_hook_active: boolean;
}

/**
 * 主函数
 */
async function main() {
  try {
    console.error('========================================');
    console.error('Claude Code Response Hook 启动');
    console.error('========================================\n');

    // 加载配置
    const config = loadConfig();
    debugLog('配置加载成功:', config);

    // 从stdin读取钩子输入数据
    const input = await readStdin();
    debugLog('接收到钩子输入:', input);

    let hookData: StopHookInput;

    try {
      hookData = JSON.parse(input);
    } catch (error) {
      console.error('解析钩子输入失败，输入内容:', input);
      throw new Error('钩子输入不是有效的JSON格式');
    }

    const { session_id, transcript_path } = hookData;

    console.error(`\n📝 会话ID: ${session_id}`);
    console.error(`📄 Transcript路径: ${transcript_path}\n`);

    // 智能检测：判断是否应该发送通知（仅在 PostToolUse hook 中启用）
    // 通过环境变量 SMART_DETECTION_ENABLED 控制
    const smartDetectionEnabled = process.env.SMART_DETECTION_ENABLED === 'true';

    if (smartDetectionEnabled) {
      console.error('🧠 智能检测模式启用');
      const should = shouldSendNotification(transcript_path, session_id);
      if (!should) {
        console.error('⏭️  智能检测判断：暂不发送通知（会话可能还在继续）');
        console.error('\n========================================');
        console.error('✓ Claude Code Response Hook 执行完成（已跳过）');
        console.error('========================================\n');
        return;
      }
      console.error('✓ 智能检测判断：应该发送通知（会话已结束）\n');
    }

    // 步骤1: 解析transcript，提取最后一条回复
    console.error('⏳ 正在解析transcript...');
    let content: string;
    try {
      content = await parseTranscript(transcript_path);
      console.error(`✓ 成功提取回复内容 (${content.length}字)\n`);
    } catch (error) {
      // 如果没有找到 assistant 消息（例如运行系统命令时），优雅退出
      if (error instanceof Error && error.message.includes('未找到包含文本内容的assistant消息')) {
        console.error('⏭️  跳过通知：此次会话没有 assistant 回复（可能是系统命令）');
        console.error('\n========================================');
        console.error('✓ Claude Code Response Hook 执行完成（已跳过）');
        console.error('========================================\n');
        return;
      }
      // 其他错误继续抛出
      throw error;
    }

    // 提取会话元数据
    const metadata = await extractSessionMetadata(transcript_path);

    // 步骤2: 生成摘要
    console.error('⏳ 正在生成摘要...');
    const summary = await generateSummary(content, config.summaryMaxLength);
    console.error(`✓ 摘要生成成功 (${summary.length}字)\n`);
    console.error('摘要内容:');
    console.error(`"${summary}"\n`);

    // 步骤3: 并行发送通知和邮件
    const tasks: Promise<void>[] = [];

    // 发送桌面通知
    if (config.notificationEnabled) {
      console.error('⏳ 正在发送桌面通知...');
      tasks.push(
        sendSummaryNotification(summary, metadata.timestamp)
          .then(() => console.error('✓ 桌面通知发送成功'))
          .catch(err => console.error('✗ 桌面通知发送失败:', err.message))
      );
    }

    // 发送邮件
    if (config.emailEnabled) {
      console.error('⏳ 正在发送电子邮件...');
      const emailSubject = generateEmailSubject(metadata.timestamp);
      tasks.push(
        sendSummaryEmail(summary, emailSubject, content)
          .then(() => console.error('✓ 电子邮件发送成功'))
          .catch(err => console.error('✗ 电子邮件发送失败:', err.message))
      );
    }

    // 等待所有任务完成
    await Promise.allSettled(tasks);

    console.error('\n========================================');
    console.error('✓ Claude Code Response Hook 执行完成');
    console.error('========================================\n');

  } catch (error) {
    console.error('\n========================================');
    console.error('✗ 执行失败:', error);
    console.error('========================================\n');
    process.exit(1);
  }
}

/**
 * 从stdin读取输入数据
 */
async function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';

    process.stdin.setEncoding('utf8');

    process.stdin.on('data', (chunk) => {
      data += chunk;
    });

    process.stdin.on('end', () => {
      resolve(data.trim());
    });

    process.stdin.on('error', (err) => {
      reject(err);
    });

    // 设置超时，如果30秒内没有收到数据则超时
    setTimeout(() => {
      if (!data) {
        reject(new Error('读取stdin超时（30秒）'));
      }
    }, 30000);
  });
}

// 运行主函数
main().catch(err => {
  console.error('未捕获的错误:', err);
  process.exit(1);
});
