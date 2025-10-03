# 快速开始指南

本指南将帮助您在5分钟内配置并运行 Claude Code Notify。

## 📋 前提条件检查

在开始之前，请确保：

- ✅ 已安装 Node.js 18 或更高版本
- ✅ 已安装 Claude Code CLI
- ✅ 拥有 Gemini API 密钥
- ✅ （可选）有SMTP邮箱用于邮件通知

## 🚀 5分钟快速安装

### 步骤 1: 下载并安装依赖

```bash
cd D:\github\claude-code-notify
npm install
npm run build
```

### 步骤 2: 配置环境变量

```bash
# 复制配置模板
copy .env.example .env

# 使用文本编辑器打开 .env
notepad .env
```

**必填配置：**

```env
GEMINI_API_KEY=AIzaSyD...  # 你的 Google Gemini API 密钥
```

> 💡 **获取 Gemini API 密钥**: https://ai.google.dev/gemini-api/docs/api-key

**可选配置（邮件功能）：**

```env
# Gmail 用户示例
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password      # Gmail应用专用密码
EMAIL_TO=recipient@example.com

# 如果不需要邮件，设置为false
EMAIL_ENABLED=false
```

### 步骤 3: 配置 Claude Code 钩子

**方法1: 手动编辑配置文件**

编辑 `~/.claude/settings.json` (通常在 `C:\Users\你的用户名\.claude\settings.json`):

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
> - Stop hook **不需要** `matcher` 字段
> - 请将路径替换为您的实际项目路径
> - 修改后需要**重启 Claude Code CLI** 才能生效

**方法2: 使用 Claude Code 命令（推荐）**

在 Claude Code CLI 中运行：

```bash
/hooks
```

然后添加上述配置。

### 步骤 4: 测试钩子

在 Claude Code 中发起一次对话，Claude 完成回复后：

1. ✅ 应该会弹出 Windows 桌面通知
2. ✅ （如果启用）会收到邮件

## 🔍 验证安装

### 检查编译输出

```bash
dir dist\index.js
```

应该显示文件存在。

### 测试环境变量

在项目目录创建测试脚本 `test-config.js`:

```javascript
import { loadConfig } from './dist/config.js';

try {
  const config = loadConfig();
  console.log('✓ 配置加载成功');
  console.log('- API Key:', config.anthropicApiKey ? '已配置' : '未配置');
  console.log('- 通知启用:', config.notificationEnabled);
  console.log('- 邮件启用:', config.emailEnabled);
} catch (error) {
  console.error('✗ 配置错误:', error.message);
}
```

运行：

```bash
node test-config.js
```

## 📧 Gmail 应用密码设置

如果使用 Gmail 发送邮件：

1. 访问 https://myaccount.google.com/security
2. 开启"两步验证"
3. 访问 https://myaccount.google.com/apppasswords
4. 生成新的应用密码
5. 将生成的16位密码填入 `.env` 的 `SMTP_PASS`

## ⚙️ 功能开关

### 仅使用桌面通知

```env
NOTIFICATION_ENABLED=true
EMAIL_ENABLED=false
```

### 仅使用邮件通知

```env
NOTIFICATION_ENABLED=false
EMAIL_ENABLED=true
```

### 同时使用两者

```env
NOTIFICATION_ENABLED=true
EMAIL_ENABLED=true
```

## 🐛 常见问题

### Q1: 钩子没有触发？

**解决方案：**
1. 检查 `~/.claude/settings.json` 配置路径是否正确
2. 确保路径使用双反斜杠 `\\` (Windows)
3. 重启 Claude Code CLI

### Q2: 提示 "缺少GEMINI_API_KEY环境变量"？

**解决方案：**
1. 确认 `.env` 文件存在于项目根目录
2. 检查 `.env` 中 `GEMINI_API_KEY` 拼写是否正确
3. 确保没有多余的空格或引号

### Q3: 邮件发送失败？

**解决方案：**

**Gmail 用户：**
- 确保使用应用专用密码，而非账户密码
- 检查是否开启了两步验证

**其他邮箱：**
- 确认 SMTP 服务器地址和端口正确
- 检查是否需要设置 `SMTP_SECURE=true`

### Q4: 桌面通知不显示？

**解决方案：**
1. 检查 Windows 通知设置
2. 确保允许应用显示通知
3. 确认 `NOTIFICATION_ENABLED=true`

## 📊 调试模式

启用详细日志输出：

```env
DEBUG=true
```

然后查看 Claude Code 终端输出，会显示详细的执行过程。

## 🎯 下一步

- 📖 阅读完整的 [README.md](README.md) 了解更多功能
- 🔧 根据需要调整摘要长度 (`SUMMARY_MAX_LENGTH`)
- 📧 配置多个收件人邮箱
- 🎨 自定义通知内容格式

## 💡 使用技巧

1. **开发环境**：设置 `DEBUG=true` 方便调试
2. **生产环境**：关闭调试模式提升性能
3. **多个收件人**：用逗号分隔多个邮箱地址
4. **安全性**：不要将 `.env` 文件提交到版本控制

---

**需要帮助？** 请查看 [README.md](README.md) 的故障排除部分或提交 Issue。
