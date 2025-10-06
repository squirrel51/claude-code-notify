/**
 * 智能会话结束检测器
 * 用于 PostToolUse hook，智能判断是否是真正的会话结束
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { debugLog } from './config.js';

interface SessionState {
  lastToolUseTimestamp: number;
  lastTranscriptHash: string;
  lastNotificationTimestamp: number;
  lastSessionId: string;  // 跟踪会话ID，防止不同会话混淆
}

const STATE_FILE = path.join(os.tmpdir(), 'claude-code-hook-state.json');
const IDLE_TIMEOUT_MS = 3000; // 3秒内没有新的工具调用，认为会话结束
const MIN_NOTIFICATION_INTERVAL_MS = 60000; // 最小通知间隔60秒，避免频繁通知

/**
 * 读取会话状态
 */
function readSessionState(): SessionState | null {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (error) {
    debugLog('读取会话状态失败:', error);
  }
  return null;
}

/**
 * 写入会话状态
 */
function writeSessionState(state: SessionState): void {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch (error) {
    debugLog('写入会话状态失败:', error);
  }
}

/**
 * 计算 transcript 文件的简单哈希
 */
function calculateTranscriptHash(transcriptPath: string): string {
  try {
    const stats = fs.statSync(transcriptPath);
    // 使用文件大小和修改时间作为简单的"哈希"
    return `${stats.size}-${stats.mtimeMs}`;
  } catch (error) {
    debugLog('计算 transcript 哈希失败:', error);
    return '';
  }
}

/**
 * 检测是否应该发送通知
 * @param transcriptPath transcript.jsonl 文件路径
 * @param sessionId 当前会话ID
 * @returns true 表示应该发送通知，false 表示跳过
 */
export function shouldSendNotification(transcriptPath: string, sessionId: string): boolean {
  const now = Date.now();
  const currentHash = calculateTranscriptHash(transcriptPath);

  debugLog('智能检测：检查是否应该发送通知');
  debugLog('当前时间:', new Date(now).toISOString());
  debugLog('会话ID:', sessionId);
  debugLog('Transcript 哈希:', currentHash);

  const state = readSessionState();

  // 情况1: 首次运行，记录状态但不发送通知
  if (!state) {
    debugLog('智能检测：首次运行，记录状态');
    writeSessionState({
      lastToolUseTimestamp: now,
      lastTranscriptHash: currentHash,
      lastNotificationTimestamp: 0,
      lastSessionId: sessionId,
    });
    return false;
  }

  // 情况2: Transcript 没有变化，跳过
  if (state.lastTranscriptHash === currentHash) {
    debugLog('智能检测：Transcript 无变化，跳过通知');
    // 更新时间戳和会话ID
    state.lastToolUseTimestamp = now;
    state.lastSessionId = sessionId;
    writeSessionState(state);
    return false;
  }

  // 情况3: 距离上次工具调用时间太短，认为还在继续工作
  const timeSinceLastToolUse = now - state.lastToolUseTimestamp;
  if (timeSinceLastToolUse < IDLE_TIMEOUT_MS) {
    debugLog(`智能检测：距离上次工具调用仅 ${timeSinceLastToolUse}ms，认为还在工作中`);
    state.lastToolUseTimestamp = now;
    state.lastTranscriptHash = currentHash;
    state.lastSessionId = sessionId;
    writeSessionState(state);
    return false;
  }

  // 情况4: 同一会话且距离上次通知时间太短，避免频繁通知
  const timeSinceLastNotification = now - state.lastNotificationTimestamp;
  const isSameSession = state.lastSessionId === sessionId;

  if (isSameSession && timeSinceLastNotification < MIN_NOTIFICATION_INTERVAL_MS) {
    debugLog(`智能检测：同一会话(${sessionId})且距离上次通知仅 ${timeSinceLastNotification}ms，跳过以避免频繁通知`);
    state.lastToolUseTimestamp = now;
    state.lastTranscriptHash = currentHash;
    writeSessionState(state);
    return false;
  }

  // 情况5: 满足所有条件，应该发送通知！
  debugLog('智能检测：✅ 检测到会话结束，应该发送通知！');
  debugLog(`会话切换: ${state.lastSessionId} -> ${sessionId}`);
  state.lastToolUseTimestamp = now;
  state.lastTranscriptHash = currentHash;
  state.lastNotificationTimestamp = now;
  state.lastSessionId = sessionId;
  writeSessionState(state);
  return true;
}

/**
 * 清理状态文件（用于测试或重置）
 */
export function clearSessionState(): void {
  try {
    if (fs.existsSync(STATE_FILE)) {
      fs.unlinkSync(STATE_FILE);
      debugLog('已清理会话状态文件');
    }
  } catch (error) {
    debugLog('清理会话状态失败:', error);
  }
}
