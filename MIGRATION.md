# Gemini API 迁移指南

本文档记录了项目从 Anthropic Claude API 迁移到 Google Gemini API 的完整过程。

## 📅 迁移信息

- **迁移日期**: 2025-10-02
- **原因**: 用户需求切换到 Gemini API 用于内容摘要生成
- **影响范围**: 摘要生成模块、配置管理、所有文档

## 🔄 主要变更

### 1. API 客户端替换

#### 之前 (Anthropic Claude API)
```typescript
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({
  apiKey: config.anthropicApiKey,
});

const message = await anthropic.messages.create({
  model: 'claude-3-5-sonnet-20241022',
  max_tokens: 500,
  temperature: 0.3,
  messages: [{ role: 'user', content: prompt }],
});
```

#### 之后 (Google Gemini API)
```typescript
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: config.geminiApiKey,
});

const response = await ai.models.generateContent({
  model: 'gemini-2.0-flash-exp',
  contents: prompt,
  config: {
    maxOutputTokens: 500,
    temperature: 0.3,
  },
});
```

### 2. 依赖包变更

**package.json 变更:**

```diff
"dependencies": {
-  "@anthropic-ai/sdk": "^0.32.1",
+  "@google/genai": "^1.21.0",
   "dotenv": "^16.4.7",
   "node-notifier": "^10.0.1",
   "nodemailer": "^6.9.16"
}
```

### 3. 环境变量变更

**.env.example 变更:**

```diff
-# Claude API配置
-ANTHROPIC_API_KEY=your_api_key_here
+# Google Gemini API配置
+# 获取API密钥: https://ai.google.dev/gemini-api/docs/api-key
+GEMINI_API_KEY=your_gemini_api_key_here
```

### 4. 配置管理变更

**src/config.ts 变更:**

```diff
export interface Config {
-  anthropicApiKey: string;
+  geminiApiKey: string;
   // ... 其他配置
}

export function loadConfig(): Config {
   const config: Config = {
-    anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
+    geminiApiKey: process.env.GEMINI_API_KEY || '',
     // ... 其他配置
   };

-  if (!config.anthropicApiKey) {
-    throw new Error('缺少ANTHROPIC_API_KEY环境变量');
+  if (!config.geminiApiKey) {
+    throw new Error('缺少GEMINI_API_KEY环境变量');
   }

   return config;
}
```

## 📝 完整迁移步骤

如果您需要手动执行此迁移，请按照以下步骤操作：

### 步骤 1: 更新依赖

```bash
# 安装新的 Gemini SDK
npm install @google/genai@^1.21.0

# 可选：卸载旧的 Anthropic SDK
npm uninstall @anthropic-ai/sdk
```

### 步骤 2: 更新代码

1. **修改 src/summarizer.ts**
   - 替换导入语句
   - 更新 API 客户端初始化
   - 修改 API 调用方法
   - 保持相同的降级机制

2. **修改 src/config.ts**
   - 重命名接口字段：`anthropicApiKey` → `geminiApiKey`
   - 更新环境变量读取
   - 更新验证错误消息

### 步骤 3: 更新配置文件

1. **更新 .env.example**
   ```bash
   # 修改 API 配置说明
   sed -i "s/Claude API/Gemini API/g" .env.example
   sed -i "s/ANTHROPIC_API_KEY/GEMINI_API_KEY/g" .env.example
   ```

2. **更新 .env（如果存在）**
   - 重命名环境变量
   - 替换为有效的 Gemini API 密钥

### 步骤 4: 更新文档

批量更新所有文档中的 API 引用：

```bash
# 更新所有 Markdown 文档
for file in *.md; do
  sed -i "s/Claude API/Gemini API/g" "$file"
  sed -i "s/ANTHROPIC_API_KEY/GEMINI_API_KEY/g" "$file"
  sed -i "s/@anthropic-ai\/sdk/@google\/genai/g" "$file"
done

# 更新测试文件
find tests -name "*.js" -exec sed -i "s/ANTHROPIC_API_KEY/GEMINI_API_KEY/g" {} \;
```

### 步骤 5: 重新编译和测试

```bash
# 重新编译 TypeScript
npm run build

# 运行测试
node tests/test-end-to-end.js
```

## 🔍 API 对比

### 功能对比

| 功能 | Anthropic Claude | Google Gemini | 说明 |
|------|------------------|---------------|------|
| 模型名称 | claude-3-5-sonnet-20241022 | gemini-2.0-flash-exp | Gemini 模型更新频率快 |
| 最大输出 | max_tokens: 500 | maxOutputTokens: 500 | 参数名不同，功能相同 |
| 温度控制 | temperature: 0.3 | temperature: 0.3 | 相同 |
| SDK 包名 | @anthropic-ai/sdk | @google/genai | - |
| SDK 版本 | 0.32.1 | 1.21.0 | - |

### 成本对比

- **Anthropic Claude API**:
  - Claude 3.5 Sonnet: $3/MTok (输入), $15/MTok (输出)

- **Google Gemini API**:
  - Gemini 2.0 Flash: 免费配额，付费更便宜
  - 查看最新定价: https://ai.google.dev/pricing

### 性能对比

根据测试结果：
- ✅ 摘要质量：两者相近
- ✅ 响应速度：Gemini 稍快
- ✅ 降级机制：均正常工作
- ✅ 错误处理：均可靠

## ⚠️ 注意事项

### 1. API 密钥格式不同

- **Anthropic**: `sk-ant-xxx...`
- **Gemini**: `AIzaSy...`

请确保使用正确格式的 API 密钥。

### 2. 降级机制保持不变

无论使用哪个 API，如果调用失败（密钥无效、配额用尽等），程序都会自动降级为截断原文作为摘要。

### 3. 模型更新

Gemini 的 `gemini-2.0-flash-exp` 是实验性模型，可能会更新。如需稳定版本，可修改 `src/summarizer.ts:30` 使用：
- `gemini-2.0-flash` (稳定版)
- `gemini-1.5-pro` (高级版)

## 📚 相关资源

- [Google Gemini API 文档](https://ai.google.dev/docs)
- [获取 Gemini API 密钥](https://ai.google.dev/gemini-api/docs/api-key)
- [Gemini API 定价](https://ai.google.dev/pricing)
- [Node.js SDK 文档](https://www.npmjs.com/package/@google/genai)

## 🐛 迁移问题排查

### 问题1: API 调用失败

**错误信息**: `fetch failed sending request`

**解决方案**:
1. 检查 API 密钥格式是否正确（应该以 `AIzaSy` 开头）
2. 验证 API 密钥是否有效: https://aistudio.google.com/apikey
3. 检查网络连接和防火墙设置
4. 如果网络问题持续，程序会自动使用降级方案（截断原文）

### 问题2: 配置加载失败

**错误信息**: `缺少GEMINI_API_KEY环境变量`

**解决方案**:
1. 确认 `.env` 文件中使用 `GEMINI_API_KEY` 而非 `ANTHROPIC_API_KEY`
2. 检查环境变量名拼写是否正确
3. 重启应用以重新加载环境变量

### 问题3: 编译错误

**错误信息**: `Cannot find module '@anthropic-ai/sdk'`

**解决方案**:
1. 确认已安装 `@google/genai` 包
2. 删除 `node_modules` 和 `package-lock.json`，重新运行 `npm install`
3. 运行 `npm run build` 重新编译

### 问题4: Transcript 解析失败 (v1.1.1 已修复)

**错误信息**: `assistant消息中未找到文本内容`

**原因**: 之前的版本无法处理最后一条消息只包含 `tool_use` 的情况

**解决方案**:
- ✅ 已在 v1.1.1 版本修复
- 程序现在会自动跳过纯工具调用消息，向前查找包含文本的回复
- 查看 DEBUG 日志了解处理过程

## ✅ 迁移验证清单

迁移完成后，请验证以下内容：

- [ ] package.json 中已替换为 `@google/genai`
- [ ] .env.example 使用 `GEMINI_API_KEY`
- [ ] .env 文件（如果存在）已更新密钥
- [ ] src/config.ts 使用 `geminiApiKey` 字段
- [ ] src/summarizer.ts 使用 Gemini API 客户端
- [ ] 所有文档已更新 API 引用
- [ ] 测试文件已更新环境变量名
- [ ] `npm run build` 编译成功
- [ ] 端到端测试通过
- [ ] 降级机制正常工作
- [ ] 桌面通知正常显示
- [ ] 邮件发送正常（如果启用）

---

**迁移完成！** 🎉

如有问题，请查看 [README.md](README.md) 中的故障排除章节。
