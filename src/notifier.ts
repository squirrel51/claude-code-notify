import notifier from 'node-notifier';
import { debugLog } from './config.js';

/**
 * 发送Windows桌面通知
 * @param title 通知标题
 * @param message 通知内容
 * @param sound 是否播放声音
 */
export async function sendNotification(
  title: string,
  message: string,
  sound: boolean = true
): Promise<void> {
  debugLog('发送桌面通知:', { title, messageLength: message.length });

  return new Promise((resolve, reject) => {
    // 限制通知内容长度，避免显示不全
    const maxLength = 200;
    const truncatedMessage = message.length > maxLength
      ? message.substring(0, maxLength) + '...'
      : message;

    notifier.notify(
      {
        title,
        message: truncatedMessage,
        sound: sound as any, // 播放系统通知声音
        wait: false, // 不等待用户操作
        timeout: 10, // 10秒后自动关闭
        // Windows特定配置
        appID: 'Claude Code Response Hook',
      } as any,
      (err, response, metadata) => {
        if (err) {
          console.error('发送通知失败:', err);
          reject(err);
        } else {
          debugLog('通知发送成功:', { response, metadata });
          resolve();
        }
      }
    );
  });
}

/**
 * 发送摘要通知
 * @param summary 摘要内容
 * @param timestamp 时间戳
 */
export async function sendSummaryNotification(summary: string, timestamp?: string): Promise<void> {
  const date = timestamp ? new Date(timestamp) : new Date();
  const timeStr = date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const title = `Claude Code 回复摘要 (${timeStr})`;

  await sendNotification(title, summary, true);
}
