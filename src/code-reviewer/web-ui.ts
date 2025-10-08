/**
 * Web UI 服务器 - 历史报告查看器
 */

import { createServer, IncomingMessage, ServerResponse } from 'http';
import { readdir, readFile } from 'fs/promises';
import { join, resolve, normalize, relative } from 'path';
import { debugLog } from '../config.js';

const PORT = 3000;
const REVIEWS_DIR = join(process.cwd(), '.claude', 'reviews');

/**
 * 启动 Web UI 服务器
 */
export async function startWebUI(): Promise<void> {
  const server = createServer(async (req, res) => {
    try {
      await handleRequest(req, res);
    } catch (error) {
      debugLog('Web UI 错误:', error);
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>服务器错误</h1>');
    }
  });

  server.listen(PORT, () => {
    console.log(`\n📊 代码审查报告查看器已启动！`);
    console.log(`🌐 访问地址: http://localhost:${PORT}`);
    console.log(`\n按 Ctrl+C 停止服务器\n`);
  });

  // 优雅关闭
  process.on('SIGINT', () => {
    console.log('\n\n👋 正在关闭服务器...');
    server.close(() => {
      console.log('✅ 服务器已关闭');
      process.exit(0);
    });
  });
}

/**
 * 处理 HTTP 请求
 */
async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = req.url ?? '/';

  // 路由处理
  if (url === '/' || url === '/index.html') {
    await serveReportList(res);
  } else if (url.startsWith('/report/')) {
    const filename = url.replace('/report/', '');

    // 验证 filename 不为空且不包含危险字符
    if (!filename || filename.trim() === '' || filename.includes('..')) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>400 - 非法请求</h1>');
      return;
    }

    await serveReportDetail(res, filename);
  } else if (url === '/api/reports') {
    await serveReportListAPI(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>404 - 页面不存在</h1>');
  }
}

/**
 * 获取所有报告列表
 */
async function getReportList(): Promise<string[]> {
  try {
    const files = await readdir(REVIEWS_DIR);
    return files
      .filter(f => f.endsWith('.md'))
      .sort()
      .reverse(); // 最新的在前面
  } catch (error) {
    debugLog('读取报告目录失败:', error);
    return [];
  }
}

/**
 * 提供报告列表页面
 */
async function serveReportList(res: ServerResponse): Promise<void> {
  const reports = await getReportList();

  const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>代码审查报告 - 历史记录</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif;
      line-height: 1.6;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      padding: 20px;
    }

    .container {
      max-width: 1200px;
      margin: 0 auto;
    }

    .header {
      background: white;
      border-radius: 12px;
      padding: 30px;
      margin-bottom: 30px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.2);
    }

    h1 {
      color: #667eea;
      font-size: 2.5em;
      margin-bottom: 10px;
    }

    .subtitle {
      color: #666;
      font-size: 1.1em;
    }

    .report-list {
      display: grid;
      gap: 20px;
    }

    .report-card {
      background: white;
      border-radius: 12px;
      padding: 25px;
      transition: transform 0.2s, box-shadow 0.2s;
      cursor: pointer;
      text-decoration: none;
      color: inherit;
      display: block;
      box-shadow: 0 4px 15px rgba(0,0,0,0.1);
    }

    .report-card:hover {
      transform: translateY(-5px);
      box-shadow: 0 10px 30px rgba(0,0,0,0.2);
    }

    .report-title {
      font-size: 1.4em;
      color: #333;
      margin-bottom: 10px;
    }

    .report-date {
      color: #888;
      font-size: 0.95em;
    }

    .empty-state {
      background: white;
      border-radius: 12px;
      padding: 60px;
      text-align: center;
      box-shadow: 0 10px 30px rgba(0,0,0,0.1);
    }

    .empty-state h2 {
      color: #666;
      margin-bottom: 15px;
    }

    .empty-state p {
      color: #999;
    }

    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 0.85em;
      font-weight: 500;
      margin-left: 10px;
    }

    .badge-count {
      background: #e3f2fd;
      color: #1976d2;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🔍 代码审查报告</h1>
      <p class="subtitle">查看历史审查报告 <span class="badge badge-count">${reports.length} 份报告</span></p>
    </div>

    ${
      reports.length > 0
        ? `
      <div class="report-list">
        ${reports
          .map(filename => {
            const date = parseReportDate(filename);
            const safeFilename = escapeHtml(filename);
            const encodedFilename = encodeURIComponent(filename);
            return `
            <a href="/report/${encodedFilename}" class="report-card">
              <div class="report-title">📄 ${safeFilename}</div>
              <div class="report-date">📅 ${date}</div>
            </a>
          `;
          })
          .join('')}
      </div>
    `
        : `
      <div class="empty-state">
        <h2>暂无审查报告</h2>
        <p>还没有生成任何代码审查报告</p>
      </div>
    `
    }
  </div>
</body>
</html>
  `;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

/**
 * 提供报告详情页面
 */
async function serveReportDetail(res: ServerResponse, filename: string): Promise<void> {
  try {
    // ===== 安全验证开始 =====

    // 1. 规范化文件名，移除开头的 ../ 路径
    const normalizedFilename = normalize(filename).replace(/^(\.\.[/\\])+/, '');

    // 2. 检查文件名是否为空
    if (!normalizedFilename || normalizedFilename.trim() === '') {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>400 - 非法请求</h1>');
      return;
    }

    // 3. 构建完整路径
    const fullPath = resolve(REVIEWS_DIR, normalizedFilename);

    // 4. 验证路径是否在允许的目录内（防止路径遍历）
    const relativePath = relative(REVIEWS_DIR, fullPath);
    if (relativePath.startsWith('..') || relativePath === '') {
      debugLog(`路径遍历攻击检测: ${filename} -> ${fullPath}`);
      res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>403 - 禁止访问</h1>');
      return;
    }

    // 5. 验证文件类型：只允许 .md 文件
    if (!fullPath.endsWith('.md')) {
      debugLog(`非法文件类型: ${filename}`);
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>400 - 非法文件类型</h1>');
      return;
    }

    // ===== 安全验证结束 =====

    // 读取文件内容
    const content = await readFile(fullPath, 'utf-8');
    const htmlContent = markdownToHTML(content);

    // 转义文件名以防止 XSS
    const safeFilename = escapeHtml(normalizedFilename);

    const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeFilename} - 代码审查报告</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif;
      line-height: 1.8;
      background: #f5f5f5;
      padding: 20px;
    }

    .container {
      max-width: 900px;
      margin: 0 auto;
    }

    .back-button {
      display: inline-block;
      padding: 10px 20px;
      background: #667eea;
      color: white;
      text-decoration: none;
      border-radius: 6px;
      margin-bottom: 20px;
      transition: background 0.2s;
    }

    .back-button:hover {
      background: #5568d3;
    }

    .report-content {
      background: white;
      border-radius: 12px;
      padding: 40px;
      box-shadow: 0 4px 15px rgba(0,0,0,0.1);
    }

    h1 {
      color: #333;
      border-bottom: 3px solid #667eea;
      padding-bottom: 15px;
      margin-bottom: 30px;
    }

    h2 {
      color: #444;
      margin-top: 40px;
      margin-bottom: 20px;
      border-bottom: 2px solid #e0e0e0;
      padding-bottom: 10px;
    }

    h3 {
      color: #555;
      margin-top: 30px;
      margin-bottom: 15px;
    }

    p {
      color: #666;
      margin-bottom: 15px;
    }

    ul, ol {
      margin-left: 30px;
      margin-bottom: 15px;
    }

    li {
      color: #666;
      margin-bottom: 8px;
    }

    code {
      background: #f4f4f4;
      padding: 2px 6px;
      border-radius: 3px;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 0.9em;
    }

    pre {
      background: #f4f4f4;
      padding: 15px;
      border-radius: 6px;
      overflow-x: auto;
      margin-bottom: 20px;
    }

    hr {
      border: none;
      border-top: 1px solid #e0e0e0;
      margin: 30px 0;
    }

    strong {
      color: #333;
    }
  </style>
</head>
<body>
  <div class="container">
    <a href="/" class="back-button">← 返回列表</a>
    <div class="report-content">
      ${htmlContent}
    </div>
  </div>
</body>
</html>
    `;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch (error) {
    debugLog('读取报告失败:', error);
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>404 - 报告不存在</h1>');
  }
}

/**
 * API: 获取报告列表（JSON）
 */
async function serveReportListAPI(res: ServerResponse): Promise<void> {
  const reports = await getReportList();
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ reports }));
}

/**
 * HTML 转义函数 - 防止 XSS 攻击
 */
function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * 解析报告文件名中的日期
 */
function parseReportDate(filename: string): string {
  // review-2024-01-15T10-30-45.md -> 2024-01-15 10:30:45
  const match = filename.match(/review-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6]}`;
  }
  return filename;
}

/**
 * 简单的 Markdown 到 HTML 转换
 * 注意：这是一个轻量级实现，仅支持报告所需的基本 Markdown 语法
 * 如果需要完整的 Markdown 支持，建议使用专业库如 marked 或 markdown-it
 */
function markdownToHTML(markdown: string): string {
  // 预处理：转义已存在的 HTML 实体（防止双重转义）
  let html = markdown;

  // 1. 处理代码块（需要先处理，避免内容被后续规则影响）
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');

  // 2. 处理标题（从高到低，避免误匹配）
  html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

  // 3. 处理粗体
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // 4. 处理列表项
  html = html.replace(/^- (.*?)$/gm, '<li>$1</li>');

  // 5. 将连续的 li 标签包装在 ul 中
  // 使用更精确的正则，避免贪婪匹配问题
  html = html.replace(/(<li>.*?<\/li>\n?)+/gs, match => {
    return `<ul>${match}</ul>`;
  });

  // 6. 处理分隔线
  html = html.replace(/^---$/gm, '<hr/>');

  // 7. 处理段落（排除已经被标签包裹的行）
  html = html.replace(/^(?!<(?:h[123]|ul|li|hr|code|strong))(.*?)$/gm, (match, p1) => {
    // 跳过空行和已有标签的行
    if (!p1.trim() || p1.startsWith('<')) return match;
    return `<p>${p1}</p>`;
  });

  // 8. 清理空段落和连续换行
  html = html.replace(/<p><\/p>/g, '');
  html = html.replace(/\n\n+/g, '\n');

  return html;
}

// 如果直接运行这个文件
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  startWebUI().catch(error => {
    console.error('启动 Web UI 失败:', error);
    process.exit(1);
  });
}
