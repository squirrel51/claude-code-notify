# 🎯 Claude Code Hook 正确配置指南

> **重要更新（2025年7月）**：Stop hook 的已知 bug 已经修复！现在可以放心使用 Stop Hook 了。

## ✅ 推荐配置（Stop Hook）

由于 Stop hook 的 bug 已经在 2025 年 7 月 9 日修复（"fixed triggering when loop ends with tool call"），我们**推荐使用 Stop Hook**，不再需要 PostToolUse + 智能检测的复杂方案。

### 📝 配置步骤

#### 1. 编辑 `~/.claude/settings.json`

**正确配置**（仅使用 Stop Hook）：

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

> ⚠️ **注意**：
> - 将路径替换为您的实际项目路径
> - Windows 路径使用双反斜杠 `\\`
> - Stop hook **不需要** `matcher` 字段
> - **不要配置** PostToolUse hook（会导致频繁通知）

#### 2. 激活配置

在 Claude Code 中运行：

```bash
/hooks
```

然后在交互式菜单中批准 Stop hook 配置，并重启 Claude Code。

#### 3. 配置环境变量

确保 `.env` 文件中**不启用**智能检测（PostToolUse 专用）：

```env
# 智能检测配置（仅用于 PostToolUse hook，Stop hook 不需要）
SMART_DETECTION_ENABLED=false
```

---

## ❌ 错误配置示例

### 错误 1: 使用 PostToolUse Hook

```json
{
  "hooks": {
    "PostToolUse": [  // ❌ 错误！会在每次工具调用后触发
      {
        "matcher": ".*",
        "hooks": [...]
      }
    ]
  }
}
```

**问题**：PostToolUse 会在**每次工具调用后**触发，导致：
- 回复未完成就发送通知
- 频繁通知（每个工具调用都触发一次）
- 用户体验极差

### 错误 2: Stop Hook 添加 matcher

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",  // ❌ 错误！Stop hook 不需要 matcher
        "hooks": [...]
      }
    ]
  }
}
```

**问题**：Stop hook 不需要 matcher 字段，添加了会导致配置无效。

### 错误 3: 同时配置 Stop 和 PostToolUse

```json
{
  "hooks": {
    "Stop": [{ "hooks": [...] }],
    "PostToolUse": [{ "hooks": [...] }]  // ❌ 错误！会重复通知
  }
}
```

**问题**：同时使用两个 hook 会导致重复通知。

---

## 🔧 Stop Hook 的优势

现在 Stop hook bug 已修复，使用它有以下优势：

1. **✅ 准确触发**：仅在 Claude 真正完成回复时触发
2. **✅ 无论是否有工具调用**：即使最后一个操作是工具调用，也能正常触发
3. **✅ 避免频繁通知**：每次对话只触发一次
4. **✅ 配置简单**：不需要复杂的智能检测逻辑

---

## 🧪 测试配置

### 测试 1: 纯文本回复

在 Claude Code 中运行：

```
请告诉我今天的日期
```

Claude 会回复文本，Stop hook 应该触发，您应该收到通知。

### 测试 2: 工具调用结束

在 Claude Code 中运行：

```
请帮我创建一个测试文件 test.txt，内容为"Hello World"
```

Claude 会调用 Write 工具，Stop hook 应该在工具调用完成后触发，您应该收到通知。

### 测试 3: 复杂操作（多个工具调用）

在 Claude Code 中运行：

```
请搜索项目中的所有 TODO 注释，并创建一个汇总文件
```

Claude 会调用多个工具（Grep、Write 等），Stop hook 应该在**所有操作完成后**触发，您应该**只收到一次**通知。

---

## 🛠️ 故障排除

### 问题 1: Stop Hook 仍然不触发

**检查项**：

1. ✅ 确认 Claude Code 版本是否 >= 2025 年 7 月 9 日的版本
2. ✅ 运行 `/hooks` 命令批准配置
3. ✅ 重启 Claude Code CLI
4. ✅ 检查 `~/.claude/logs/` 中的日志文件

**如何查看 Claude Code 版本**：

```bash
claude --version
```

如果版本较旧，请更新到最新版本。

### 问题 2: 收到多次通知

**原因**：可能同时配置了 Stop 和 PostToolUse hook。

**解决方案**：
1. 打开 `~/.claude/settings.json`
2. 检查是否有 PostToolUse 配置
3. 删除 PostToolUse 配置，只保留 Stop hook
4. 运行 `/hooks` 重新批准配置
5. 重启 Claude Code

### 问题 3: 通知时间不对

**已修复**：v1.2.1 版本已修复时间显示问题，现在使用最后一条 assistant 消息的时间戳。

### 问题 4: 通知内容包含颜文字

**已修复**：v1.2.1 版本已添加颜文字清除功能。

**如果仍有问题**：
1. 运行 `npm run build` 重新编译
2. 重启 Claude Code
3. 启用 `DEBUG=true` 查看详细日志

---

## 📊 配置对比

| 配置方案 | 触发时机 | 通知频率 | 可靠性 | 推荐度 |
|---------|---------|---------|--------|--------|
| **Stop Hook（当前推荐）** | Claude 完成回复时 | 每次对话1次 | ⭐⭐⭐⭐⭐ | 🌟🌟🌟🌟🌟 |
| PostToolUse + 智能检测（旧方案） | 每次工具调用后 | 多次 | ⭐⭐ | ❌ 不推荐 |
| PreToolUse（错误配置） | 每次工具调用前 | 多次 | ❌ | ❌ 错误 |

---

## 📚 相关资源

- [Claude Code Hooks 官方文档](https://docs.claude.com/en/docs/claude-code/hooks)
- [GitHub Issue #3113 - Stop Hook Bug](https://github.com/anthropics/claude-code/issues/3113)
- [GitHub Issue #3118 - Missing STOP Hook Event](https://github.com/anthropics/claude-code/issues/3118)
- [Claude Code Changelog - Stop Hook 修复](https://claudelog.com/claude-code-changelog/)

---

## 📝 总结

- ✅ **Stop hook bug 已修复**（2025年7月9日）
- ✅ **推荐使用 Stop Hook**（不要使用 PostToolUse）
- ✅ **配置简单**（不需要智能检测）
- ✅ **可靠性高**（每次对话只触发一次）

**配置要点**：
1. 只使用 Stop hook
2. 不要添加 matcher 字段
3. 不要同时配置 PostToolUse
4. 运行 `/hooks` 批准配置
5. 重启 Claude Code

祝您使用愉快！🎉
