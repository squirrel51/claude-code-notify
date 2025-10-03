# Claude Code Hooks 创意应用指南

> 🎨 从 9 种钩子事件中发掘无限可能 - 基于 GitHub 社区实践和官方文档

## 📚 目录

1. [钩子事件总览](#钩子事件总览)
2. [创意应用场景](#创意应用场景)
3. [GitHub 优秀案例](#github-优秀案例)
4. [实战方案设计](#实战方案设计)
5. [组合使用技巧](#组合使用技巧)

---

## 🎯 钩子事件总览

### 1. **PreToolUse** - 工具执行前
**触发时机**: Claude 准备执行工具（Bash、Read、Edit 等）之前

**典型用途**:
- 🔒 安全防护：阻止危险命令
- ✅ 验证检查：确认文件路径合法性
- 📋 权限控制：限制敏感文件访问
- 📊 操作日志：记录所有工具调用

### 2. **PostToolUse** - 工具执行后
**触发时机**: 工具成功执行完成后

**典型用途**:
- 🎨 自动格式化：代码美化（prettier、black、gofmt）
- 🧪 自动测试：修改后立即运行测试
- 📝 自动提交：Git 自动 add/commit
- 🔔 通知提醒：文件变更通知

### 3. **Notification** - 通知发送时
**触发时机**: Claude Code 发送通知时

**典型用途**:
- 📱 多渠道转发：Slack、Discord、钉钉
- 🔊 音效提示：播放系统声音
- 📊 通知聚合：收集所有通知到中心日志
- 🎯 智能过滤：只转发重要通知

### 4. **UserPromptSubmit** - 用户提交提示时
**触发时机**: 用户按下回车提交提示词**之前**

**典型用途**:
- 🔍 敏感词检测：阻止包含密码的提示
- 📝 上下文注入：自动添加项目规范
- 🎯 提示词增强：自动补充技术细节
- 📊 用量统计：记录所有用户输入

### 5. **SessionStart** - 会话开始时
**触发时机**: 启动新会话或恢复会话时

**典型用途**:
- 📋 加载上下文：读取项目 TODO、Issues
- 🔧 环境检查：验证依赖、配置
- 📊 会话初始化：创建工作目录
- 🎯 目标设定：显示今日任务列表

### 6. **Stop** - Claude 结束回复前
**触发时机**: Claude 准备结束当前回复时

**典型用途**:
- 📝 自动摘要：生成对话总结（本项目）
- 🔔 完成通知：桌面/邮件提醒
- 📊 使用统计：记录 token 消耗
- 🎯 质量检查：验证输出完整性

### 7. **SubagentStop** - 子代理结束前
**触发时机**: Task 工具调用的子代理准备结束时

**典型用途**:
- 🔄 工作流控制：强制继续未完成任务
- 📊 子任务跟踪：记录子代理执行情况
- 🎯 结果验证：检查子任务输出
- 🔗 任务编排：协调多个子代理

### 8. **PreCompact** - 对话压缩前
**触发时机**: Claude Code 准备压缩对话历史时

**典型用途**:
- 💾 备份对话：保存完整历史
- 📊 数据分析：分析对话模式
- 🎯 关键提取：保存重要决策
- 📝 文档生成：自动生成会议纪要

### 9. **SessionEnd** - 会话结束时
**触发时机**: 会话结束时

**典型用途**:
- 📊 成本统计：计算会话费用
- 🧹 清理工作：删除临时文件
- 📝 总结报告：生成会话报告
- 💾 数据归档：保存会话快照

---

## 💡 创意应用场景

### 🎨 **场景 1: 智能代码质量守护**

**组合钩子**: PreToolUse + PostToolUse

```bash
# PreToolUse - 阻止修改 production 文件
if [[ "$TOOL_NAME" == "Edit" ]] && [[ "$FILE_PATH" =~ ^production/ ]]; then
  echo "🚨 禁止直接修改生产环境文件！"
  exit 2  # 阻止操作
fi

# PostToolUse - 自动格式化和测试
if [[ "$TOOL_NAME" == "Edit" ]] && [[ "$FILE_PATH" =~ \.ts$ ]]; then
  prettier --write "$FILE_PATH"
  npm test -- "$FILE_PATH"
fi
```

**实际效果**:
- ✅ 保护关键文件
- ✅ 自动代码格式化
- ✅ 即时运行测试
- ✅ 减少人为错误

### 🔊 **场景 2: 多模态通知系统**

**组合钩子**: Stop + Notification

```python
# Stop Hook - Claude 完成任务时
import pyttsx3  # 文字转语音

engine = pyttsx3.init()
engine.say("Claude has completed the task")
engine.runAndWait()

# 同时发送多渠道通知
send_slack_message(summary)
send_discord_webhook(summary)
play_sound("completion.wav")
```

**GitHub 案例**: [Claudio](https://github.com/chrstphrchvz/claudio) - 为 Claude Code 添加原生音效

**实际效果**:
- 🔊 语音播报任务完成
- 📱 Slack/Discord 同步通知
- 🎵 自定义音效提示
- 👁️ 多人协作实时同步

### 🔐 **场景 3: 安全卫士**

**组合钩子**: UserPromptSubmit + PreToolUse

```javascript
// UserPromptSubmit - 提示词安全检查
const dangerousPatterns = [
  /sk-[a-zA-Z0-9]{48}/,  // API 密钥
  /password\s*[=:]/i,     // 密码
  /rm\s+-rf\s+\//        // 危险命令
];

if (dangerousPatterns.some(pattern => pattern.test(prompt))) {
  console.error("⚠️ 检测到敏感信息或危险操作！");
  exit(2);  // 阻止提交
}

// PreToolUse - 命令白名单
const allowedCommands = ['git', 'npm', 'node', 'python'];
if (!allowedCommands.includes(command)) {
  exit(2);  // 阻止执行
}
```

**实际效果**:
- 🔒 防止 API 密钥泄露
- 🛡️ 阻止危险命令执行
- 📋 命令白名单控制
- 🔍 实时安全审计

### 📊 **场景 4: AI 会话分析仪**

**组合钩子**: SessionStart + PreCompact + SessionEnd

```python
# SessionStart - 初始化会话追踪
session_id = os.getenv('SESSION_ID')
session_data = {
    'start_time': datetime.now(),
    'prompts': [],
    'tools_used': [],
    'files_modified': []
}

# PreCompact - 压缩前备份
backup_conversation(session_id, full_transcript)
analyze_conversation_patterns(full_transcript)

# SessionEnd - 生成报告
report = {
    'duration': calculate_duration(),
    'total_prompts': len(session_data['prompts']),
    'tools_used': Counter(session_data['tools_used']),
    'files_modified': len(session_data['files_modified']),
    'estimated_cost': calculate_api_cost()
}
save_session_report(session_id, report)
```

**实际效果**:
- 📈 会话使用统计
- 💰 成本自动计算
- 📊 工具使用分析
- 📝 自动生成报告

### 🤖 **场景 5: 多代理编排系统**

**组合钩子**: SubagentStop + Stop

```bash
# SubagentStop - 子任务验证
if ! validate_subtask_output "$SUBAGENT_OUTPUT"; then
  echo "🔄 子任务未完成，需要继续执行..."
  echo '{"decision": "block", "reason": "Output validation failed, please provide complete implementation"}' | jq
  exit 2
fi

# Stop - 工作流控制
if [ -f ".workflow_queue" ]; then
  next_task=$(head -n1 .workflow_queue)
  echo "📋 下一个任务: $next_task"
  # 自动启动下一个子代理
  echo "Task: $next_task"
fi
```

**GitHub 案例**: [claude-code-hooks-multi-agent-observability](https://github.com/disler/claude-code-hooks-multi-agent-observability)

**实际效果**:
- 🔄 自动任务编排
- ✅ 结果质量验证
- 📋 工作流队列管理
- 🎯 多代理协同工作

### 📝 **场景 6: 自动文档生成器**

**组合钩子**: PostToolUse + SessionEnd

```python
# PostToolUse - 函数修改后自动生成文档
if tool_name == "Edit" and file_path.endswith('.py'):
    # 自动生成/更新 docstring
    generate_docstrings(file_path)

    # 更新 API 文档
    update_api_docs(file_path)

# SessionEnd - 生成变更日志
git_diff = subprocess.check_output(['git', 'diff', '--stat'])
ai_summary = call_ai_api(f"总结以下变更:\n{git_diff}")

with open('CHANGELOG.md', 'a') as f:
    f.write(f"\n## {datetime.now().strftime('%Y-%m-%d')}\n")
    f.write(ai_summary)
```

**实际效果**:
- 📝 自动生成函数文档
- 📚 实时更新 API 文档
- 📋 自动维护 CHANGELOG
- 🎯 代码即文档

### 🎮 **场景 7: 游戏化编程体验**

**组合钩子**: Stop + SessionEnd

```javascript
// Stop - 成就系统
const achievements = {
  'first_commit': '🏆 首次提交',
  'bug_hunter': '🐛 修复 10 个 Bug',
  'speed_demon': '⚡ 单日完成 50 个任务',
  'test_master': '🧪 测试覆盖率 100%'
};

checkAchievements(session_data);
playAchievementSound();

// SessionEnd - 经验值和等级
const xp = calculateXP(session_data);
const level = calculateLevel(total_xp);

console.log(`🎮 会话结束！获得 ${xp} XP`);
console.log(`📊 当前等级: ${level}`);
updateLeaderboard(user, xp);
```

**实际效果**:
- 🏆 成就系统激励
- 📈 经验值和等级
- 🎯 排行榜竞争
- 🎮 编程更有趣

---

## 🌟 GitHub 优秀案例

### 1. **awesome-claude-code** ⭐️
**作者**: hesreallyhim
**链接**: https://github.com/hesreallyhim/awesome-claude-code

**亮点**:
- 📚 精选命令、文件和工作流集合
- 🛠️ `/create-hook` 命令 - 智能钩子创建向导
- 🔊 Claudio - OS 原生音效库
- 📦 ClaudoPro - 专业钩子和斜杠命令集合

### 2. **claude-code-hooks-mastery** 🎓
**作者**: disler
**链接**: https://github.com/disler/claude-code-hooks-mastery

**亮点**:
- 📖 完整的钩子教程
- 🎯 涵盖所有 8 种生命周期事件
- 🤖 子代理和元代理教学
- 💡 TTS 播放示例

### 3. **claude-code-hooks-multi-agent-observability** 👁️
**作者**: disler
**链接**: https://github.com/disler/claude-code-hooks-multi-agent-observability

**亮点**:
- 📊 实时多代理监控
- 🔍 事件追踪系统
- 📈 可视化 Dashboard
- 🎯 工作流调试工具

### 4. **claude-hooks** 🛡️
**作者**: decider
**链接**: https://github.com/decider/claude-hooks

**亮点**:
- 🐍 Python 轻量级钩子系统
- ✅ 自动验证和质量检查
- 🔔 智能通知系统
- 🔒 安全防护机制

### 5. **claude-code-hooks** 🚀
**作者**: EvanL1
**链接**: https://github.com/EvanL1/claude-code-hooks

**亮点**:
- 📦 综合钩子集合
- 🔐 安全检查钩子
- 🤖 自动化工作流
- 📝 开发体验优化

### 6. **GitButler 集成** 🌿
**链接**: https://blog.gitbutler.com/automate-your-ai-workflows-with-claude-code-hooks

**亮点**:
- 🌳 每个会话独立分支 `refs/heads/claude/<session-id>`
- 🔄 自动提交会话变更
- 📊 会话历史隔离
- 🎯 多会话并行开发

### 7. **实用 Gists** 📝

**UserPromptSubmit - 阻止 "You're right"**
https://gist.github.com/ljw1004/34b58090c16ee6d5e6f13fce07463a31
```python
# 防止 Claude 过度认同
if "you're right" in response.lower():
    inject_reminder("Please provide technical analysis instead of agreement")
```

---

## 🛠️ 实战方案设计

### 方案 1: 完整的 CI/CD 集成

**钩子组合**: PreToolUse + PostToolUse + Stop

```yaml
# .claude/hooks.yml
PreToolUse:
  - name: "Branch Protection"
    matcher: "Edit"
    script: |
      if [[ "$(git branch --show-current)" == "main" ]]; then
        echo "🚫 禁止直接在 main 分支修改！"
        exit 2
      fi

PostToolUse:
  - name: "Auto Test & Lint"
    matcher: "Edit"
    script: |
      npm run lint
      npm test
      git add -A
      git commit -m "auto: $(date)"

Stop:
  - name: "Deploy Preview"
    script: |
      if [[ -f "netlify.toml" ]]; then
        netlify deploy --draft
        echo "🚀 预览部署: https://preview-${SESSION_ID}.netlify.app"
      fi
```

### 方案 2: 团队协作增强

**钩子组合**: SessionStart + Stop + SessionEnd

```bash
# SessionStart - 加载团队上下文
team_status=$(curl -s "https://api.linear.app/team/status")
blockers=$(jq -r '.blockers[]' <<< "$team_status")

echo "📋 团队当前阻塞项:"
echo "$blockers"

# Stop - 更新进度
curl -X POST "https://api.linear.app/progress" \
  -d "session_id=$SESSION_ID" \
  -d "summary=$(cat /tmp/session_summary.txt)"

# SessionEnd - 发送日报
generate_daily_report | send_to_slack "#dev-updates"
```

### 方案 3: 智能上下文管理

**钩子组合**: UserPromptSubmit + PreCompact

```javascript
// UserPromptSubmit - 自动补充上下文
const projectContext = {
  coding_style: readFile('.claude/style-guide.md'),
  current_sprint: readFile('.claude/sprint-goals.md'),
  known_bugs: readFile('.claude/known-issues.md')
};

output({
  additionalContext: JSON.stringify(projectContext)
});

// PreCompact - 保存关键决策
const decisions = extractDecisions(transcript);
appendFile('.claude/decisions.log', decisions);
```

---

## 🔗 组合使用技巧

### 技巧 1: 钩子链式调用

```bash
# PreToolUse → PostToolUse 数据传递
# PreToolUse
echo "$TOOL_DATA" > /tmp/pretool-$SESSION_ID.json

# PostToolUse
pretool_data=$(cat /tmp/pretool-$SESSION_ID.json)
# 基于预处理数据决定后处理逻辑
```

### 技巧 2: 条件触发优化

```python
# 只在特定文件类型触发
IMPORTANT_FILES = ['.py', '.js', '.ts', '.go']

if any(file_path.endswith(ext) for ext in IMPORTANT_FILES):
    run_expensive_check()
else:
    run_quick_check()
```

### 技巧 3: 跨钩子状态管理

```bash
# 使用 Redis/SQLite 共享状态
STATE_DB="/tmp/claude-hooks-state.db"

# SessionStart
sqlite3 $STATE_DB "INSERT INTO sessions VALUES ('$SESSION_ID', datetime('now'))"

# Stop
sqlite3 $STATE_DB "UPDATE sessions SET end_time=datetime('now') WHERE id='$SESSION_ID'"

# SessionEnd
duration=$(sqlite3 $STATE_DB "SELECT end_time - start_time FROM sessions WHERE id='$SESSION_ID'")
```

### 技巧 4: 异步执行优化

```bash
# 耗时操作后台执行
(
  generate_comprehensive_report
  send_to_dashboard
) &  # 后台运行，不阻塞 Claude

echo "✅ 报告生成中..."
exit 0
```

---

## 📋 最佳实践

### ✅ DO

1. **保持钩子快速** - 避免阻塞 Claude 工作流
2. **使用后台任务** - 耗时操作异步执行
3. **提供清晰反馈** - stdout 输出对用户友好的信息
4. **错误处理完善** - 捕获异常，优雅降级
5. **日志记录详细** - 便于调试和审计

### ❌ DON'T

1. **避免无限循环** - 可能导致系统卡死
2. **不要硬编码路径** - 使用环境变量
3. **避免同步重操作** - 影响用户体验
4. **不要忽略错误** - 可能导致数据丢失
5. **避免过度触发** - 合理使用 matcher 过滤

---

## 🚀 下一步探索

1. **尝试组合你的第一个钩子**
   - 从简单的 Stop hook 开始
   - 逐步添加 PreToolUse/PostToolUse

2. **参考 GitHub 社区实践**
   - Star 和学习优秀项目
   - 贡献你的创意钩子

3. **构建团队钩子库**
   - 共享最佳实践
   - 统一开发规范

4. **探索高级场景**
   - AI 辅助钩子生成
   - 跨项目钩子复用
   - 钩子性能优化

---

## 📚 参考资源

- 📖 [Claude Code 官方文档](https://docs.claude.com/en/docs/claude-code/hooks)
- 🎓 [Hooks 入门指南](https://docs.claude.com/en/docs/claude-code/hooks-guide)
- 💡 [GitButler Blog](https://blog.gitbutler.com/automate-your-ai-workflows-with-claude-code-hooks)
- 🌟 [Awesome Claude Code](https://github.com/hesreallyhim/awesome-claude-code)

---

**💡 提示**: 本指南基于 Claude Code 2025 年最新特性，部分功能可能因版本而异。

**🎯 目标**: 让每个开发者都能构建自己的智能编程助手！

---

*最后更新: 2025-10-02*
