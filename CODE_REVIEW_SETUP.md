# 代码审查功能配置指南

## 功能概述

代码审查功能会在每次 Claude 完成回复后自动运行，对 Git 变更的文件进行全面检查，包括：

- ✅ **TypeScript 类型检查**：检查类型错误
- ✅ **ESLint 代码规范**：检查代码风格和最佳实践
- ✅ **Prettier 格式检查**：检查代码格式
- ✅ **自定义规则检查**：基于 `.claude/custom-rules.json` 的自定义规则
- ✅ **AI 智能审查**：6 大维度的深度代码分析（需求、规范、Bug、性能、安全、兼容性）

## 配置步骤

### 1. 环境变量配置 (.env 文件)

确保 `.env` 文件中包含以下配置：

```env
# 代码审查配置
REVIEW_ENABLED=true                    # 是否启用代码审查功能
REVIEW_AUTO_TRIGGER=true               # 是否自动触发（Stop Hook）
REVIEW_SAVE_REPORT=true                # 是否保存报告到 .claude/reviews/
REVIEW_SEND_EMAIL=false                # 是否发送审查报告邮件
REVIEW_MIN_CHANGES=1                   # 最小变更文件数（小于此值跳过审查）

# 代码审查检查器开关（可选，默认都启用）
REVIEW_TYPESCRIPT_ENABLED=true         # TypeScript 类型检查
REVIEW_ESLINT_ENABLED=true             # ESLint 代码规范检查
REVIEW_PRETTIER_ENABLED=true           # Prettier 代码格式检查
REVIEW_CUSTOM_RULES_ENABLED=true       # 自定义规则检查
REVIEW_AI_ENABLED=true                 # AI 智能审查

# 性能优化配置
MAX_FILE_SIZE_MB=5                     # 最大文件大小（MB），超过则跳过审查

# DeepSeek API 配置（AI 审查需要）
DEEPSEEK_API_KEY=your_api_key_here
DEEPSEEK_API_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

### 2. Claude Code Hook 配置

在 `C:\Users\你的用户名\.claude\settings.json` 中配置 Stop Hook：

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node D:\\github\\claude_code_hooks\\run-code-review.js",
            "description": "AI 代码审查（6大维度）"
          },
          {
            "type": "command",
            "command": "node D:\\github\\claude_code_hooks\\dist\\index.js",
            "description": "Claude 回复摘要通知"
          }
        ]
      }
    ]
  }
}
```

**注意**：
- 请将路径 `D:\\github\\claude_code_hooks` 替换为你的项目实际路径
- Windows 路径需要使用双反斜杠 `\\`
- Hook 会按顺序执行，代码审查会在通知之前执行

### 3. 自定义规则配置（可选）

如果需要自定义代码检查规则，创建文件 `.claude/custom-rules.json`：

```json
[
  {
    "id": "no-console-log",
    "pattern": "console\\.log\\s*\\(",
    "severity": "warning",
    "message": "不建议使用 console.log，请使用日志系统",
    "suggestion": "使用 debugLog() 或专门的日志库"
  },
  {
    "id": "no-any-type",
    "pattern": ":\\s*any\\b",
    "severity": "error",
    "message": "禁止使用 any 类型",
    "suggestion": "使用具体的类型定义或 unknown"
  },
  {
    "id": "require-error-handling",
    "pattern": "async\\s+\\w+\\s*\\([^)]*\\)\\s*{[^}]*}(?!.*catch)",
    "severity": "warning",
    "message": "异步函数缺少错误处理",
    "suggestion": "添加 try-catch 或 .catch() 处理错误"
  }
]
```

### 4. 审查报告位置

代码审查报告会保存到 `.claude/reviews/` 目录：

```
.claude/reviews/
├── review-2025-10-08-10-30-45.md     # Markdown 格式报告
├── review-2025-10-08-10-30-45.json   # JSON 格式报告（机器可读）
└── latest.md                          # 最新报告的符号链接
```

## 触发机制

### 自动触发（推荐）

配置 Stop Hook 后，每次 Claude 完成回复时会自动触发代码审查：

1. Claude 完成回复
2. Stop Hook 触发
3. 运行 `run-code-review.js`
4. 检测 Git 变更
5. 如果变更文件数 >= `REVIEW_MIN_CHANGES`，执行审查
6. 生成报告并输出到终端
7. 保存报告到 `.claude/reviews/`

### 手动触发

也可以随时手动运行代码审查：

```bash
# 方式1：使用入口脚本
node run-code-review.js

# 方式2：直接调用（强制执行，忽略 minChanges）
node dist/code-reviewer/index.js
```

## 审查流程

```
┌─────────────────────────────────────────┐
│ 1. Git 分析：检测变更文件               │
└─────────────┬───────────────────────────┘
              ↓
┌─────────────────────────────────────────┐
│ 2. 并发执行检查器：                     │
│    - TypeScript 类型检查                │
│    - ESLint 代码规范                    │
│    - Prettier 格式检查                  │
│    - 自定义规则检查                     │
└─────────────┬───────────────────────────┘
              ↓
┌─────────────────────────────────────────┐
│ 3. AI 智能审查（6大维度）：             │
│    ① 需求实现完整性                     │
│    ② 代码规范检查                       │
│    ③ Bug 分析                           │
│    ④ 性能瓶颈分析                       │
│    ⑤ 安全漏洞检查                       │
│    ⑥ 业务逻辑兼容性                     │
└─────────────┬───────────────────────────┘
              ↓
┌─────────────────────────────────────────┐
│ 4. 生成报告：                           │
│    - Markdown 格式（人类可读）          │
│    - JSON 格式（机器可读）              │
│    - 终端彩色输出                       │
└─────────────────────────────────────────┘
```

## 常见问题

### Q: 代码审查会阻塞 Claude 的工作吗？

A: 不会。代码审查在 Stop Hook 中异步执行，即使审查失败或超时，也不会影响 Claude 的正常工作。

### Q: 可以禁用某些检查器吗？

A: 可以！在 `.env` 文件中设置对应的检查器为 `false`：

```env
REVIEW_TYPESCRIPT_ENABLED=false   # 禁用 TypeScript 检查
REVIEW_AI_ENABLED=false           # 禁用 AI 审查（节省 API 费用）
```

### Q: AI 审查的费用如何？

A: 使用 DeepSeek API，每次审查约消耗 2000-4000 tokens，成本极低（约 ￥0.001-0.002/次）。如果担心费用，可以设置 `REVIEW_AI_ENABLED=false` 禁用 AI 审查。

### Q: 如何调试代码审查功能？

A: 设置 `DEBUG=true` 启用详细日志：

```env
DEBUG=true
```

然后查看终端输出的调试信息。

### Q: 代码审查报告保存在哪里？

A: 默认保存在 `.claude/reviews/` 目录，你可以将这个目录添加到 `.gitignore` 避免提交到代码仓库：

```gitignore
# .gitignore
.claude/reviews/
```

## 配置示例

### 最小配置（仅基础检查）

```env
REVIEW_ENABLED=true
REVIEW_MIN_CHANGES=1
REVIEW_AI_ENABLED=false           # 禁用 AI 审查，节省费用
REVIEW_SAVE_REPORT=false          # 不保存报告
```

### 完整配置（全部功能）

```env
REVIEW_ENABLED=true
REVIEW_AUTO_TRIGGER=true
REVIEW_SAVE_REPORT=true
REVIEW_SEND_EMAIL=true            # 发送邮件通知
REVIEW_MIN_CHANGES=1
REVIEW_AI_ENABLED=true            # 启用 AI 审查
DEBUG=true                        # 启用调试日志
```

## 技术支持

如果遇到问题，请检查：

1. ✅ `.env` 文件配置是否正确
2. ✅ `DEEPSEEK_API_KEY` 是否有效
3. ✅ Hook 路径是否正确（绝对路径）
4. ✅ `.claude/reviews/` 目录是否可写
5. ✅ 项目是否在 Git 仓库中

启用 `DEBUG=true` 可以查看详细的执行日志。

---

配置完成后，每次 Claude 完成代码修改，都会自动运行代码审查并生成详细的报告！✨
