# Claude Code Notify

> 🤖 Claude Code 智能通知工具 - 自动生成摘要并发送桌面通知和邮件提醒

## 📚 快速导航

- 📖 [完整安装指南](#安装步骤) - 5 分钟快速开始
- 🎯 [正确配置指南](CORRECT_CONFIGURATION.md) - **Stop Hook 正确配置（推荐）** ⭐⭐⭐
- 🔧 [Hook 配置指南](HOOK_CONFIGURATION_GUIDE.md) - 历史配置方案参考
- 🎨 [钩子创意应用](HOOKS_CREATIVE_GUIDE.md) - 探索 9 种钩子的无限可能
- 🔧 [故障排除指南](TROUBLESHOOTING_REPORT.md) - 问题诊断和解决方案
- 📝 [版本变更日志](CHANGELOG.md) - 了解最新更新
- 🚀 [Gemini API 迁移指南](MIGRATION.md) - API 迁移详细说明

## 📋 功能特性

- ✅ **自动触发**: 在 Claude Code 完成回复后自动运行
- 📝 **智能摘要**: 使用 Gemini API 生成简明扼要的中文摘要（100字以内）
- 🔔 **桌面通知**: 在 Windows 通知栏显示摘要内容
- 📧 **邮件提醒**: 发送格式化的 HTML 邮件到指定邮箱
- ⚙️ **灵活配置**: 支持环境变量配置所有参数
- 🔧 **功能开关**: 可独立启用/禁用通知和邮件功能

## 🏗️ 架构设计

```
Claude 完成回复
  ↓
Stop 钩子触发
  ↓
读取 transcript.jsonl
  ↓
提取最后一条 assistant 消息
  ↓
调用 Gemini API 生成摘要
  ↓
并行执行:
  ├─ Windows 桌面通知
  └─ SMTP 邮件发送
```

## 📦 安装步骤

### 前置要求

- Node.js 18+
- Claude Code CLI
- Gemini API 密钥
- SMTP 邮箱账户（用于邮件功能）

### 1. 克隆或下载项目

```bash
git clone <repository-url>
cd claude-code-notify
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

复制 `.env.example` 为 `.env`:

```bash
copy .env.example .env
```

编辑 `.env` 文件，填入您的配置:

```env
# Gemini API配置
GEMINI_API_KEY=your_api_key_here

# 摘要配置
SUMMARY_MAX_LENGTH=100
# 摘要格式：structured（结构化三段式，推荐）| classic（经典简洁格式）
SUMMARY_FORMAT=structured

# SMTP邮件配置（Gmail示例）
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
EMAIL_FROM=your_email@gmail.com
EMAIL_TO=recipient@example.com

# 功能开关
NOTIFICATION_ENABLED=true
EMAIL_ENABLED=true

# 调试模式
DEBUG=false
```

#### 📧 SMTP 配置说明

**Gmail 配置:**
1. 开启两步验证
2. 生成应用专用密码: https://myaccount.google.com/apppasswords
3. 使用生成的密码作为 `SMTP_PASS`

**其他邮箱提供商:**
- **QQ邮箱**: `smtp.qq.com:587`
- **163邮箱**: `smtp.163.com:465` (设置 `SMTP_SECURE=true`)
- **Outlook**: `smtp-mail.outlook.com:587`

### 4. 编译 TypeScript

```bash
npm run build
```

### 5. 配置 Claude Code 钩子

**方法 1: 直接编辑配置文件（推荐）**

编辑 `~/.claude/settings.json`，在 `hooks` 字段添加 Stop 钩子:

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

> ⚠️ **重要提示**:
> - Stop hook **不需要** `matcher` 字段（matcher 仅用于 PreToolUse/PostToolUse 事件）
> - 请将路径 `D:\\github\\claude-code-notify` 替换为您的实际项目路径
> - Windows 路径需要使用双反斜杠 `\\` 或正斜杠 `/`

**🔥 关键步骤 - 激活配置（必须）**:

编辑 settings.json 后，配置不会立即生效。必须执行以下步骤：

1. **在 Claude Code 中运行**:
   ```
   /hooks
   ```

2. **在交互式菜单中**:
   - 查看 Stop hook 是否显示
   - 批准/启用该配置
   - 保存更改

3. **重启 Claude Code CLI**

> 🛡️ **安全特性**: 这是 Claude Code 的安全机制，防止恶意钩子修改立即生效。所有钩子配置都需要通过 `/hooks` 命令审核批准。

**方法 2: 使用交互式命令（更简单）**

1. 在 Claude Code 中运行: `/hooks`
2. 选择 "Add Stop Hook"
3. 输入命令: `node D:\github\claude-code-notify\dist\index.js`
4. 保存配置

### 6. 测试钩子

在 Claude Code 中进行一次对话，Claude 回复完成后应该会:
1. 显示 Windows 桌面通知
2. 发送邮件到配置的邮箱

## 🎯 使用示例

### 结构化格式摘要（默认）

**桌面通知效果**

```
标题: Claude Code 回复摘要 (14:30)
内容: 📋 代码分析 | payment.ts
      → 排查订单支付流程异常，定位到第127行空指针问题
      ✓ 已修复并添加错误处理
```

**邮件内容**

邮件包含:
- 📋 结构化的摘要内容（任务类型、主要对象、核心操作、结果状态）
- ⏰ 生成时间戳
- 📄 完整的原始回复内容（可折叠查看）

**结构化格式示例：**

```
📋 Git操作 | feature/user-auth
→ 审查3个提交记录，发现配置文件冲突
→ 待解决：合并main分支前需处理冲突
```

```
📋 性能优化 | Home.tsx
→ 实现代码分割、组件懒加载、移除冗余依赖
✓ 加载时间从3.2s降至1.1s
```

### 经典格式摘要

将 `.env` 中的 `SUMMARY_FORMAT` 设置为 `classic` 即可使用经典简洁格式：

```
标题: Claude Code 回复摘要 (14:30)
内容: Claude已完成代码重构任务，优化了数据库查询性能，
      添加了索引并实现了缓存机制...
```

## 🔧 项目结构

```
claude-code-notify/
├── src/
│   ├── index.ts              # 主入口，处理钩子输入
│   ├── config.ts             # 配置管理
│   ├── transcript-parser.ts  # 解析 JSONL 文件（智能跳过纯工具调用）
│   ├── summarizer.ts         # Gemini API 摘要生成
│   ├── notifier.ts           # Windows 桌面通知
│   └── email-sender.ts       # SMTP 邮件发送
├── dist/                     # 编译输出
├── .env.example              # 环境变量模板
├── package.json              # 项目配置
├── tsconfig.json             # TypeScript 配置
├── install.bat               # Windows 安装脚本
├── README.md                 # 本文档
├── QUICKSTART.md             # 快速开始指南
├── MIGRATION.md              # Gemini API 迁移指南
└── CHANGELOG.md              # 版本变更日志
```

## 📝 配置选项

### 环境变量说明

| 变量名 | 说明 | 默认值 | 必填 |
|--------|------|--------|------|
| `GEMINI_API_KEY` | Gemini API 密钥 | - | ✅ |
| `SUMMARY_MAX_LENGTH` | 摘要最大字数 | 100 | ❌ |
| `SUMMARY_FORMAT` | 摘要格式：`structured`（结构化三段式）或 `classic`（经典简洁格式） | structured | ❌ |
| `SMTP_HOST` | SMTP 服务器地址 | smtp.gmail.com | ⚠️* |
| `SMTP_PORT` | SMTP 端口 | 587 | ⚠️* |
| `SMTP_SECURE` | 是否使用 SSL | false | ❌ |
| `SMTP_USER` | 发件人邮箱 | - | ⚠️* |
| `SMTP_PASS` | 邮箱密码/应用密码 | - | ⚠️* |
| `EMAIL_FROM` | 发件人显示名 | 同 SMTP_USER | ❌ |
| `EMAIL_TO` | 收件人邮箱（逗号分隔） | - | ⚠️* |
| `NOTIFICATION_ENABLED` | 启用桌面通知 | true | ❌ |
| `EMAIL_ENABLED` | 启用邮件发送 | true | ❌ |
| `DEBUG` | 调试模式 | false | ❌ |

> ⚠️* 当 `EMAIL_ENABLED=true` 时为必填

### 功能开关

如果只需要桌面通知，不需要邮件:

```env
NOTIFICATION_ENABLED=true
EMAIL_ENABLED=false
```

## 🐛 故障排除

### 问题1: 桌面通知不显示

**解决方案:**
- 检查 Windows 通知设置是否允许通知
- 确认 `NOTIFICATION_ENABLED=true`
- 查看终端输出的错误信息

### 问题2: 邮件发送失败

**解决方案:**
- 检查 SMTP 配置是否正确
- Gmail 用户确保使用应用专用密码，而非账户密码
- 检查防火墙是否阻止 SMTP 端口
- 启用 DEBUG 模式查看详细日志: `DEBUG=true`

### 问题3: 钩子未触发

**最常见原因：配置未激活** 🔥

直接编辑 settings.json 后，配置不会自动生效。**必须**通过 `/hooks` 命令批准配置：

1. 运行 `/hooks` 命令
2. 在菜单中查看并批准 Stop hook 配置
3. 重启 Claude Code CLI

> 🛡️ 这是安全特性，防止恶意钩子修改立即生效

**其他常见原因和解决方案:**

1. **钩子配置位置错误** ❌
   ```json
   // 错误：配置在 PreToolUse（每次工具调用前触发）
   "PreToolUse": [
     {
       "hooks": [{"type": "command", "command": "node ..."}]
     }
   ]
   ```

   ✅ **正确配置：应该在 Stop 事件**
   ```json
   "Stop": [
     {
       "hooks": [{"type": "command", "command": "node ..."}]
     }
   ]
   ```

2. **添加了不必要的 matcher 字段** ❌
   - Stop hook 不需要 `matcher` 字段
   - matcher 仅用于 PreToolUse/PostToolUse 事件

3. **已知 Bug: Stop hook 在工具调用后不触发** ⚠️
   - 如果 Claude 的最后一个操作是工具调用，Stop hook 可能不会触发
   - 这是已知 bug（GitHub Issue #3113, #3118）
   - **🌟 推荐解决方案**: 查看 [Hook 配置指南](HOOK_CONFIGURATION_GUIDE.md)，使用 **PostToolUse + 智能检测** 实现真正的自动触发！
   - **临时解决方案**: 要求 Claude 在回复结束时添加文本（例如："完成"）

4. **其他检查项:**
   - 确认命令路径是否正确（使用绝对路径）
   - 确保已运行 `npm run build` 编译代码
   - 启用 `DEBUG=true` 查看终端输出
   - 查看 `~/.claude/logs/` 中的日志文件

### 问题4: 摘要生成失败

**解决方案:**
- 检查 `GEMINI_API_KEY` 是否有效
- 确认 API 密钥有足够的配额
- 检查网络连接和防火墙设置
- 钩子会自动降级使用截断的原文作为摘要

### 问题5: 解析 transcript 失败

**错误信息**: `assistant消息中未找到文本内容`

**原因**: 程序跳过了纯工具调用的消息，向前查找包含文本的回复

**解决方案**:
- 这是正常行为，程序会自动跳过 `tool_use` 消息
- 确保 Claude 的回复中包含文本内容
- 查看 DEBUG 日志了解跳过了哪些消息
- 如果所有 assistant 消息都是纯工具调用，说明会话中没有文本回复

## 🔍 调试模式

启用调试模式获取详细日志:

```env
DEBUG=true
```

调试日志会输出到 stderr，包括:
- 配置加载信息
- Transcript 解析过程
- API 调用详情
- 通知和邮件发送状态

## 🚀 高级用法

### 自定义摘要格式

**结构化格式（推荐）：**

结构化格式使用三段式布局，清晰展示任务类型、主要对象、核心操作和结果状态：

```env
SUMMARY_FORMAT=structured
```

格式示例：
```
📋 [任务类型] | [主要对象]
→ [核心操作摘要]
✓ [关键结果] / → [待完成事项]
```

**经典格式：**

经典格式生成简洁的单段落摘要，适合喜欢传统风格的用户：

```env
SUMMARY_FORMAT=classic
```

### 自定义摘要长度

修改 `.env`:

```env
SUMMARY_MAX_LENGTH=200
```

### 多个收件人

```env
EMAIL_TO=user1@example.com,user2@example.com,user3@example.com
```

### 仅在特定项目启用

在项目级别的 `.claude/settings.json` 配置钩子，而非全局配置。

## 📚 技术栈

- **Node.js** - 运行时环境
- **TypeScript** - 类型安全的开发语言
- **@google/genai** - Gemini API 客户端
- **node-notifier** - 跨平台桌面通知
- **nodemailer** - 邮件发送库
- **dotenv** - 环境变量管理

## 📄 许可证

MIT License

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📮 联系方式

如有问题或建议，请通过以下方式联系:
- 提交 GitHub Issue
- 发送邮件至项目维护者

---

**享受自动化的 Claude Code 工作流！** 🎉
