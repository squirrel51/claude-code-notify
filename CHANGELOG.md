# 变更日志

本文档记录项目的所有重要变更。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.2.1] - 2025-10-03

### 🐛 重要修复

- **时间显示错误**：修复通知时间显示错误的问题
  - **问题**：使用了会话开始时间（transcript 第一行），而非会话结束时间
  - **修复**：从最后一条 assistant 消息中获取时间戳
  - **影响**：通知和邮件现在显示正确的完成时间
  - **文件**：`src/transcript-parser.ts:116-167`

- **总结内容问题**：修复总结内容为截断而非真正总结的问题
  - **问题1**：短内容（≤ 200 字符）直接使用本地算法，跳过 Gemini API
  - **问题2**：颜文字（如 `(￣ω￣)ノ`）未被清除
  - **修复1**：移除"短内容直接使用本地算法"的逻辑，始终调用 Gemini API
  - **修复2**：添加颜文字清除的正则表达式
  - **影响**：通知内容现在是真正的摘要，不再包含颜文字
  - **文件**：`src/summarizer.ts:10-108, 116-188`

- **回复未完成就通知**（最严重）：修复 PostToolUse hook 导致的频繁通知问题
  - **问题**：使用 PostToolUse hook 导致每次工具调用后都触发通知
  - **根本原因**：智能检测逻辑错误，工具调用间隔 > 3 秒时误判为会话结束
  - **解决方案**：废弃 PostToolUse + 智能检测方案，改回 Stop Hook
  - **依据**：Stop hook bug 已在 2025 年 7 月 9 日修复（"fixed triggering when loop ends with tool call"）
  - **影响**：现在只在 Claude 真正完成回复时触发通知，避免频繁通知

### 📝 文档

- **新增 CORRECT_CONFIGURATION.md**：正确的 Stop Hook 配置指南（2500+ 字）
  - 说明 Stop hook bug 已修复（2025年7月9日）
  - 推荐使用 Stop Hook（不要使用 PostToolUse）
  - 提供正确的配置示例和错误配置示例
  - 包含测试方法和故障排除指南
  - 配置对比表格和性能分析

- **更新 README.md**：
  - 添加"正确配置指南"链接（标记为推荐 ⭐⭐⭐）
  - 将旧的 Hook 配置指南标记为"历史配置方案参考"

- **废弃智能检测功能**：
  - `smart-stop-detector.ts` 保留但不推荐使用
  - `SMART_DETECTION_ENABLED` 默认为 false
  - PostToolUse + 智能检测方案标记为"旧方案"

### 🔧 代码优化

- **颜文字清除正则**：
  ```typescript
  // 匹配括号内包含特殊符号的模式
  /[（(][^)）]*[￣ω＾°ﾟ▽_*;<>|/\\~`´•][^)）]*[)）]/g
  // 移除其他常见颜文字符号
  /[ノﾉ～〜┐┌━─｀´＾￣＿]/g
  ```

- **时间戳获取逻辑**：
  - 从最后一条 assistant 消息获取时间戳
  - 如果找不到，使用当前时间作为降级方案

- **Gemini API 提示词优化**：
  - 添加"不要使用emoji、颜文字或特殊符号"的要求
  - 添加短内容处理说明

### 📊 配置变更

**推荐配置**（Stop Hook）：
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

**废弃配置**（PostToolUse + 智能检测）：
- ❌ 废弃原因：Stop hook bug 已修复，PostToolUse 会导致频繁通知
- ⚠️ 如果已配置，请改为 Stop Hook

### 🎯 用户体验改进

- ✅ **时间准确**：通知显示正确的完成时间（会话结束时间，非开始时间）
- ✅ **内容整洁**：完全移除所有颜文字和特殊符号
- ✅ **真正总结**：始终使用 Gemini API 生成摘要（除非 API 失败）
- ✅ **通知准确**：只在回复真正完成时触发一次，避免频繁通知
- ✅ **移动端友好**：简洁的摘要内容，无需滚动查看

### 🔗 相关资源

- [GitHub Issue #3113 - Stop Hook Bug](https://github.com/anthropics/claude-code/issues/3113)
- [GitHub Issue #3118 - Missing STOP Hook Event](https://github.com/anthropics/claude-code/issues/3118)
- [Claude Code Changelog - Stop Hook 修复](https://claudelog.com/claude-code-changelog/)

---

## [1.2.0] - 2025-10-03

### ✨ 新增功能

- **智能会话结束检测**: 新增 `smart-stop-detector.ts` 模块
  - 实现智能检测算法，判断是否真的是会话结束
  - 支持 PostToolUse hook，解决 Stop hook 不触发的问题
  - 基于文件变化、时间间隔、防重复通知的多层检测
  - 3秒空闲超时 + 10秒最小通知间隔
  - 通过 `SMART_DETECTION_ENABLED` 环境变量控制启用

- **本地智能摘要算法**: 完全重写 `summarizer.ts`
  - 新增 `generateLocalSummary()` 函数，不依赖外部 API
  - 4 策略智能提取：首段提取 → 关键词匹配 → 列表项提取 → 兜底策略
  - 全面内容清理：移除 emoji、markdown 标记、代码块、链接
  - 智能截断：在标点符号处截断，保持语义完整性
  - 解决了通知内容凌乱、截断、包含 emoji 的问题

- **API 超时机制**:
  - Gemini API 调用增加 5 秒超时限制
  - 使用 `Promise.race` 模式实现快速失败
  - 超时后自动降级到本地算法，确保通知可靠性

### 🐛 修复

- **TypeScript 类型错误**: 修复 `summarizer.ts` 中的 `error` 类型处理
  - 正确处理 catch 块中的 unknown 类型
  - 使用 `error instanceof Error` 类型守卫

### 📝 文档

- **新增 HOOK_CONFIGURATION_GUIDE.md**: 完整的 Hook 配置指南（8000+ 字）
  - 详细说明 Stop hook bug 的根本原因（GitHub Issue #3113, #3118）
  - 提供 3 种解决方案：PostToolUse + 智能检测、Stop Hook、混合策略
  - 包含配置步骤、测试方法、性能影响分析
  - 提供故障排除和参数调整指南

- **更新 README.md**:
  - 在快速导航中添加 Hook 配置指南链接（标记为推荐 ⭐）
  - 更新"问题3: 钩子未触发"部分，添加智能解决方案链接
  - 强调推荐使用 PostToolUse + 智能检测方案

- **更新 .env.example**:
  - 添加 `SMART_DETECTION_ENABLED` 配置项
  - 添加详细的注释说明

### 🔧 优化

- **短内容直接使用本地算法**:
  - 当内容长度 ≤ 200 字符时，直接使用本地算法
  - 避免不必要的 API 调用，提升性能

### 🧪 测试

- **测试文件**: 创建 `tests/test-summary-algorithm.js`
  - 验证本地摘要算法正确工作
  - 测试 emoji 和 markdown 清理功能
  - 测试不同长度的摘要生成

### 🎯 用户体验改进

- **解决用户反馈的问题**:
  - ✅ 通知内容不再凌乱，完全清除 emoji 和 markdown 标记
  - ✅ 内容真正总结，不再是简单截断
  - ✅ 提供自动触发解决方案，无需每次说"完成"
  - ✅ 移动端查看体验大幅提升

---

## [1.1.1] - 2025-10-02

### 🐛 修复

- **Transcript 解析优化**: 修复当最后一条 assistant 消息只包含 `tool_use` 而无文本内容时解析失败的问题
  - 现在会智能跳过纯工具调用消息，向前查找最近的包含文本内容的回复
  - 添加详细的 DEBUG 日志，显示跳过的消息
  - 提供更友好的错误提示信息

### 📝 文档

- 更新 README.md 添加新的故障排除条目（问题5）
- 更新项目结构说明，标注 transcript-parser 的智能跳过功能
- 添加 CHANGELOG.md 版本变更日志

### 🧪 测试

- 验证修复后的程序可以正确处理纯工具调用消息
- 测试确认桌面通知和邮件发送功能正常

---

## [1.1.0] - 2025-10-02

### ⚡ 重大变更

- **API 迁移**: 从 Anthropic Claude API 迁移到 Google Gemini API
  - 替换 SDK: `@anthropic-ai/sdk` → `@google/genai`
  - 模型切换: `claude-3-5-sonnet-20241022` → `gemini-2.0-flash-exp`
  - 环境变量: `ANTHROPIC_API_KEY` → `GEMINI_API_KEY`

### 🐛 修复

- **Stop hook 配置**: 修正 settings.json 配置示例
  - 移除不必要的 `matcher` 字段（Stop hook 不需要 matcher）
  - 根据官方文档更新配置格式
  - 添加重要提示：修改配置后需要重启 Claude Code CLI

### 📝 文档

- 创建 MIGRATION.md - 完整的 Gemini API 迁移指南
- 更新 README.md - 修正 Stop hook 配置说明，扩展故障排除章节
- 更新 QUICKSTART.md - 修正配置示例和 API 密钥获取链接
- 更新 PROJECT_SUMMARY.md - 添加版本记录和技术栈更新

### 🔧 优化

- 批量更新所有文档中的 API 引用
- 更新测试文件中的环境变量名

---

## [1.0.0] - 2025-10-01

### ✨ 功能

初始版本发布，包含以下核心功能：

#### 核心功能
- **Stop 钩子集成**: 在 Claude Code 完成回复后自动触发
- **Transcript 解析**: 读取 JSONL 格式的对话记录，提取最后一条 assistant 回复
- **智能摘要生成**: 使用 Anthropic Claude API 生成中文摘要（100字以内）
- **桌面通知**: Windows 系统托盘通知，显示摘要内容
- **邮件发送**: SMTP 发送格式化的 HTML 邮件

#### 高级特性
- **环境变量配置**: 使用 .env 文件统一管理配置
- **功能开关**: 独立控制桌面通知和邮件功能
- **调试模式**: 详细的日志输出用于问题排查
- **多收件人支持**: 邮件可发送给多个收件人
- **降级机制**: API 调用失败时自动使用截断原文作为摘要
- **错误处理**: 完善的异常捕获和友好的错误提示

#### 技术栈
- **运行时**: Node.js 18+
- **语言**: TypeScript (类型安全)
- **API**: Anthropic Claude API (claude-3-5-sonnet)
- **通知**: node-notifier
- **邮件**: nodemailer
- **配置**: dotenv

#### 文档
- README.md - 完整的项目文档（6700+ 字）
- QUICKSTART.md - 5分钟快速开始指南
- TEST_REPORT.md - 详细的测试报告
- TEST_SUMMARY.md - 测试总结
- PROJECT_SUMMARY.md - 项目开发总结

#### 开发工具
- TypeScript 编译配置
- 自动化安装脚本 (install.bat)
- 环境变量模板 (.env.example)
- 钩子配置示例

---

## 版本说明

### 版本号规则

本项目使用语义化版本号：`主版本号.次版本号.修订号`

- **主版本号**: 不兼容的 API 修改
- **次版本号**: 向下兼容的功能性新增
- **修订号**: 向下兼容的问题修正

### 版本标签

- ✨ 新增功能
- 🐛 问题修复
- 📝 文档更新
- ⚡ 重大变更
- 🔧 优化改进
- 🧪 测试相关
- 🔒 安全修复

---

## 未来计划

### v1.2.0 (计划中)
- [ ] 支持 macOS 和 Linux 桌面通知
- [ ] 添加 Slack/Discord 等其他通知渠道
- [ ] 支持自定义摘要提示词
- [ ] 添加摘要历史记录功能

### v1.3.0 (计划中)
- [ ] Web Dashboard 查看历史摘要
- [ ] 配置文件热重载
- [ ] 性能监控和统计
- [ ] 单元测试覆盖

### v2.0.0 (规划中)
- [ ] 支持多种 AI API（OpenAI, Anthropic, Gemini 等）
- [ ] 插件化架构
- [ ] 可视化配置界面
- [ ] 多语言支持

---

## 贡献指南

欢迎提交 Issue 和 Pull Request！

提交 PR 时请：
1. 更新相关文档
2. 添加测试用例
3. 在 CHANGELOG.md 的 [Unreleased] 章节记录变更
4. 遵循现有的代码风格

---

**项目仓库**: [GitHub](https://github.com/your-username/claude-code-notify)

**许可证**: MIT License
