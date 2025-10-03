# Stop Hook 未触发问题诊断报告

## 📊 问题概述

用户配置了 Stop hook，但 Claude Code 完成回复后没有收到桌面通知和邮件提醒。

## 🔍 深度分析结果

### 1. ✅ 代码层面 - 正常
- **Transcript 解析**: 已修复，可以正确跳过纯工具调用消息
- **手动测试**: 使用 `cat test-hook-input.json | node dist/index.js` 测试成功
  - ✓ 桌面通知发送成功 (通知ID: 12152)
  - ✓ 邮件发送成功 (sonshu51@163.com)
- **降级机制**: API 失败时正确使用截断原文

### 2. ✅ 配置文件 - 已修正
- **位置**: `C:\Users\sonsh\.claude\settings.json`
- **Stop hook**: 已正确配置在第 20-29 行
- **matcher 字段**: 已移除（Stop hook 不需要 matcher）
- **命令路径**: `node D:\\github\\claude-code-notify\\dist\\index.js`

### 3. ❌ 配置生效机制 - 问题根源

**发现的关键问题：**

#### 问题 A: 配置需要批准才能生效 🔴
根据 Claude Code 官方文档和 GitHub Issue #2814：

> **安全特性**: 直接编辑 settings.json 的钩子配置**不会立即生效**，需要在 `/hooks` 菜单中查看和批准才能应用。这是为了防止恶意钩子修改影响当前会话。

**影响**:
- 用户直接编辑了 settings.json
- 但没有通过 `/hooks` 命令批准更改
- 因此钩子配置实际上没有被 Claude Code 加载

#### 问题 B: Stop Hook 在工具调用后不触发 🔴
根据 GitHub Issue #3113 和 #3118：

> **已知 Bug**: Stop hook 在 Claude 的最后一个操作是工具调用（tool call）时**不会被触发**。这个 bug 影响多个版本（v1.0.37, v1.0.43 等）。

**复现条件**:
1. Claude 使用工具（Bash, Read, Edit 等）
2. 工具调用后立即停止，没有输出文本
3. Stop hook 不会被触发

**当前版本**: 2.0.5 - 可能已修复，但需要验证

### 4. 🔧 环境信息
- **Claude Code 版本**: 2.0.5
- **操作系统**: Windows
- **Node.js**: 已安装（钩子程序可运行）
- **配置文件路径**: `C:\Users\sonsh\.claude\settings.json`

## 🎯 根本原因总结

钩子没有触发的原因是**配置未被激活**：

1. ❌ 用户直接编辑了 settings.json
2. ❌ 没有运行 `/hooks` 命令批准更改
3. ❌ Claude Code 没有加载钩子配置
4. ❌ Stop 事件发生时钩子不存在

## ✅ 解决方案

### 方案 1: 使用 /hooks 命令激活配置（推荐）

**步骤：**

1. **在 Claude Code 中运行命令**:
   ```
   /hooks
   ```

2. **在交互式菜单中**:
   - 查看 Stop hook 配置是否显示
   - 如果显示，批准/启用该配置
   - 如果不显示，说明配置有问题

3. **验证配置**:
   - 菜单中应该显示：
     ```
     Stop Hook:
       - Command: node D:\github\claude-code-notify\dist\index.js
     ```

4. **测试钩子**:
   - 配置激活后，进行一次对话
   - Claude 回复完成后应该触发钩子

### 方案 2: 通过 /hooks 命令直接配置

如果方案 1 不显示配置，使用交互式配置：

1. 运行 `/hooks`
2. 选择 "Add Stop Hook"
3. 输入命令：`node D:\github\claude-code-notify\dist\index.js`
4. 保存配置

### 方案 3: 检查已知 Bug 的影响

如果上述方案都不起作用，可能是 Stop hook 在工具调用后不触发的 bug：

**临时解决方案**:
- 要求 Claude 在回复最后**添加一句文本**（而不是以工具调用结束）
- 例如："请在回复结束时说'完成'"

**示例对话**:
```
用户: 帮我检查一下代码，并在最后说"检查完成"
Claude: [使用工具检查代码] 检查完成 ✓
       ↑ 这样 Stop hook 就会触发
```

## 🔬 进一步诊断步骤

### 1. 验证 /hooks 命令
```bash
# 在 Claude Code 中运行
/hooks
```

**期望结果**:
- 显示交互式菜单
- 列出所有配置的钩子
- 包含 Stop hook 配置

### 2. 检查 Claude Code 日志

**Windows 日志位置**:
```
%USERPROFILE%\.claude\logs\
```

**查找内容**:
- Hook 执行记录
- 错误信息
- Stop 事件触发记录

### 3. 手动触发测试

使用最近的 transcript 文件手动触发钩子：

```bash
cd D:\github\claude-code-notify

# 构造钩子输入
$transcript = "C:\Users\sonsh\.claude\projects\D--github-claude-code-hooks\bbaeaef0-f711-40ef-94a7-53a3d504ac57.jsonl"
$input = @{
    session_id = "test-manual"
    transcript_path = $transcript
    stop_hook_active = $true
} | ConvertTo-Json -Compress

# 运行钩子
echo $input | node dist/index.js
```

**期望输出**:
- 配置加载成功
- 解析 transcript
- 生成摘要
- 发送通知和邮件

## 📝 配置验证清单

- [ ] settings.json 中 Stop hook 已正确配置
- [ ] 运行 `/hooks` 命令查看配置
- [ ] 在 /hooks 菜单中批准/启用配置
- [ ] 重启 Claude Code CLI
- [ ] 测试对话，Claude 回复后观察是否触发
- [ ] 检查 Windows 通知中心
- [ ] 检查邮箱（包括垃圾邮件）
- [ ] 启用 DEBUG=true 查看详细日志

## 🚨 重要注意事项

### 1. 配置激活是必须的
- ❌ 直接编辑 settings.json **不够**
- ✅ 必须通过 `/hooks` 命令**批准配置**
- ✅ 这是 Claude Code 的**安全特性**

### 2. Stop Hook 的触发条件
- ✅ Claude 完成文本回复后触发
- ❌ 纯工具调用后可能不触发（已知 bug）
- ✅ 用户中断时不触发（正常行为）

### 3. 版本兼容性
- 当前版本: 2.0.5
- 已知问题版本: v1.0.37, v1.0.43, v1.0.51-v1.0.52
- 可能需要更新到最新版本

## 📚 参考资料

1. **Claude Code Hooks 官方文档**:
   - https://docs.claude.com/en/docs/claude-code/hooks

2. **相关 GitHub Issues**:
   - #3113: Stop Hook not triggered after tool call
   - #3118: Missing STOP Hook Event After Final Tool Call
   - #2814: Claude Code Hooks System Issues
   - #3579: User settings hooks not loading

3. **项目文档**:
   - README.md - 完整配置指南
   - QUICKSTART.md - 快速开始
   - CHANGELOG.md - 版本变更记录

---

**诊断时间**: 2025-10-02
**Claude Code 版本**: 2.0.5
**问题状态**: 已识别根本原因，提供解决方案
