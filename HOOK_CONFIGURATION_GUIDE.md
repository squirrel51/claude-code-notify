# Hook 配置指南 - 解决 Stop Hook 不自动触发问题

## 📋 问题背景

Claude Code 的 Stop hook 存在一个已知 bug（GitHub Issues [#3113](https://github.com/anthropics/claude-code/issues/3113), [#3118](https://github.com/anthropics/claude-code/issues/3118)）：

> **当 Claude 的最后一个操作是工具调用（tool use）时，Stop hook 可能不会触发。**

这导致用户无法在每次会话结束时自动收到通知，除非 Claude 在回复结束时添加文本（例如："完成"）。

本指南提供了**三种解决方案**，让您可以实现真正的自动触发通知！

---

## 🎯 三种解决方案对比

| 方案 | 优点 | 缺点 | 推荐场景 |
|------|------|------|----------|
| **方案 A: PostToolUse + 智能检测** | ✅ 完全自动触发<br>✅ 智能判断会话结束<br>✅ 避免频繁通知 | ⚠️ 需要启用智能检测<br>⚠️ 有3秒延迟 | 🌟 **最推荐**，适合所有用户 |
| **方案 B: Stop Hook（默认）** | ✅ 简单直接<br>✅ 无需额外配置 | ❌ 工具调用后不触发<br>❌ 需要文本结尾 | 仅适合纯文本回复场景 |
| **方案 C: 混合策略** | ✅ 覆盖所有情况<br>✅ 最可靠 | ⚠️ 配置复杂<br>⚠️ 可能重复通知 | 适合高级用户 |

---

## 🌟 方案 A: PostToolUse Hook + 智能检测（推荐）

### 工作原理

PostToolUse hook 会在**每次工具调用后**触发，但我们使用**智能检测算法**来判断是否真的是会话结束：

1. **文件变化检测**: 检查 transcript 文件是否有新内容
2. **时间间隔检测**: 3秒内没有新的工具调用 → 认为会话结束
3. **防重复通知**: 10秒内最多发送1次通知

### 配置步骤

#### 1. 编辑 `~/.claude/settings.json`

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": ".*",
        "hooks": [
          {
            "type": "command",
            "command": "node D:\\github\\claude-code-notify\\dist\\index.js",
            "env": {
              "SMART_DETECTION_ENABLED": "true"
            }
          }
        ]
      }
    ]
  }
}
```

> ⚠️ **重要**: 将路径替换为您的实际项目路径！

#### 2. 更新 `.env` 文件

```env
# 启用智能检测
SMART_DETECTION_ENABLED=true
```

#### 3. 激活配置

```bash
# 在 Claude Code 中运行
/hooks
```

然后在交互式菜单中批准配置，并重启 Claude Code。

### 工作效果

```
用户: 帮我创建一个新文件
Claude: [调用 Write 工具] → PostToolUse 触发 → 智能检测: 可能还有后续操作 → 跳过通知
Claude: [3秒后无新操作] → PostToolUse 再次检查 → 智能检测: 会话已结束 → ✅ 发送通知！
```

### 优点

- ✅ **完全自动触发**：无需 Claude 添加"完成"等文本
- ✅ **智能判断**：避免中间过程的频繁通知
- ✅ **可靠性高**：覆盖所有工具调用场景

### 限制

- ⏱️ 有 3 秒延迟（等待确认会话结束）
- 📊 会在每次工具调用后检查（但不会发送通知）

---

## 📝 方案 B: Stop Hook（默认方案）

### 工作原理

Stop hook 在 Claude **完成回复**时触发，但存在已知 bug：如果最后一个操作是工具调用，hook 不会触发。

### 配置步骤

#### 1. 编辑 `~/.claude/settings.json`

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node D:\\github\\claude-code-notify\\dist\\index.js"
          }
        ]
      }
    ]
  }
}
```

#### 2. 激活配置

```bash
/hooks
```

### 工作效果

```
✅ 纯文本回复 → Stop hook 触发 → 发送通知
❌ 以工具调用结束 → Stop hook 不触发 → 没有通知
```

### 优点

- ✅ 配置简单
- ✅ 无延迟

### 限制

- ❌ **不可靠**：工具调用后不触发
- ⚠️ 需要 Claude 在回复结束时添加文本（例如："完成"）

### 解决方法

如果选择此方案，可以通过以下方式确保触发：

**方法1: 在 CLAUDE.md 中添加指令**

```markdown
# 项目级 .claude/CLAUDE.md

在每次回复结束时，请说"完成"。
```

**方法2: 在全局配置中添加**

在 `C:\Users\<用户名>\.claude\CLAUDE.md` 中添加：

```markdown
在每次回复结束时，请说"完成"或类似的结束语。
```

---

## 🔀 方案 C: 混合策略（最可靠）

### 工作原理

同时使用 **Stop hook** 和 **PostToolUse hook**，覆盖所有情况：

- Stop hook 处理纯文本回复
- PostToolUse hook 处理工具调用后的情况

### 配置步骤

#### 1. 编辑 `~/.claude/settings.json`

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node D:\\github\\claude-code-notify\\dist\\index.js"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*",
        "hooks": [
          {
            "type": "command",
            "command": "node D:\\github\\claude-code-notify\\dist\\index.js",
            "env": {
              "SMART_DETECTION_ENABLED": "true"
            }
          }
        ]
      }
    ]
  }
}
```

#### 2. 更新 `.env` 文件

```env
SMART_DETECTION_ENABLED=true
```

#### 3. 激活配置

```bash
/hooks
```

### 工作效果

```
场景1: 纯文本回复
Claude: "好的，我已经完成了任务" → Stop hook 触发 → ✅ 发送通知

场景2: 以工具调用结束
Claude: [调用 Write 工具] → PostToolUse 触发 → 智能检测 → ✅ 发送通知

场景3: 混合回复（文本 + 工具调用）
Claude: "让我创建文件..." [调用 Write 工具] "完成"
  → PostToolUse 检查（跳过，因为还有文本）
  → Stop hook 触发 → ✅ 发送通知
```

### 优点

- ✅ **最可靠**：覆盖所有情况
- ✅ **无遗漏**：无论 Claude 如何回复都能触发

### 限制

- ⚠️ 配置较复杂
- ⚠️ 可能在极少数情况下重复通知（智能检测会尽力避免）

---

## 🧪 测试配置

### 1. 测试 PostToolUse Hook

在 Claude Code 中运行：

```
请帮我创建一个测试文件 test.txt，内容为"Hello World"
```

Claude 会调用 Write 工具，PostToolUse hook 应该会触发。

### 2. 测试 Stop Hook

在 Claude Code 中运行：

```
请告诉我今天的日期
```

Claude 只会回复文本（不调用工具），Stop hook 应该会触发。

### 3. 查看日志

启用调试模式查看详细日志：

```env
DEBUG=true
```

日志会显示在 stderr 中（终端输出）。

---

## 🔧 智能检测参数调整

如果您想调整智能检测的行为，可以修改 `src/smart-stop-detector.ts` 中的参数：

```typescript
const IDLE_TIMEOUT_MS = 3000;               // 空闲超时（毫秒）
const MIN_NOTIFICATION_INTERVAL_MS = 10000; // 最小通知间隔（毫秒）
```

修改后需要重新编译：

```bash
npm run build
```

---

## 📊 性能影响

### 方案 A: PostToolUse + 智能检测

- **触发频率**: 每次工具调用后（~10-50次/会话）
- **性能影响**: 极小（仅文件哈希计算和状态检查）
- **通知频率**: 实际发送通知 ~1次/会话

### 方案 B: Stop Hook

- **触发频率**: 每次会话结束1次
- **性能影响**: 无
- **通知频率**: ~1次/会话（如果触发的话）

### 方案 C: 混合策略

- **触发频率**: Stop + PostToolUse
- **性能影响**: 与方案A相同
- **通知频率**: ~1次/会话（智能检测避免重复）

---

## 🐛 故障排除

### 问题1: PostToolUse Hook 没有触发

**检查项**:
- ✅ 配置中包含 `"matcher": ".*"`
- ✅ 已运行 `/hooks` 命令批准配置
- ✅ 已重启 Claude Code

### 问题2: 收到了太多通知

**解决方案**:
- 确认 `SMART_DETECTION_ENABLED=true` 已启用
- 增加 `MIN_NOTIFICATION_INTERVAL_MS` 参数

### 问题3: 通知延迟太长

**解决方案**:
- 减少 `IDLE_TIMEOUT_MS` 参数（但不建议低于 2000ms）

### 问题4: 仍然没有收到通知

**检查项**:
- 查看终端输出的调试信息（启用 `DEBUG=true`）
- 检查 `~/.claude/logs/` 中的日志文件
- 验证 transcript 文件路径是否正确

---

## 📝 总结

### 推荐配置

**大多数用户**（推荐）：

```
✅ 使用方案 A: PostToolUse + 智能检测
```

**需要最高可靠性的用户**：

```
✅ 使用方案 C: 混合策略
```

**只处理纯文本回复的用户**：

```
✅ 使用方案 B: Stop Hook
```

---

## 🔗 相关资源

- [Claude Code Hooks 官方文档](https://docs.claude.com/en/docs/claude-code/hooks)
- [GitHub Issue #3113](https://github.com/anthropics/claude-code/issues/3113)
- [GitHub Issue #3118](https://github.com/anthropics/claude-code/issues/3118)
- [TROUBLESHOOTING_REPORT.md](./TROUBLESHOOTING_REPORT.md)
- [HOOKS_CREATIVE_GUIDE.md](./HOOKS_CREATIVE_GUIDE.md)

---

**祝您使用愉快！如有问题，请提交 GitHub Issue。** 🎉
