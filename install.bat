@echo off
REM Claude Code Response Hook 安装脚本 (Windows)

echo ========================================
echo Claude Code Response Hook 安装向导
echo ========================================
echo.

REM 检查Node.js是否已安装
node --version >nul 2>&1
if errorlevel 1 (
    echo [错误] 未检测到Node.js，请先安装Node.js
    echo 下载地址: https://nodejs.org/
    pause
    exit /b 1
)

echo [1/5] 检测到Node.js...
node --version
echo.

REM 检查Claude Code配置目录
set CLAUDE_DIR=%USERPROFILE%\.claude
if not exist "%CLAUDE_DIR%" (
    echo [错误] 未找到Claude Code配置目录: %CLAUDE_DIR%
    echo 请确保已安装Claude Code
    pause
    exit /b 1
)

echo [2/5] 找到Claude Code配置目录: %CLAUDE_DIR%
echo.

REM 安装依赖
echo [3/5] 正在安装npm依赖...
call npm install
if errorlevel 1 (
    echo [错误] npm install 失败
    pause
    exit /b 1
)
echo.

REM 编译TypeScript
echo [4/5] 正在编译TypeScript代码...
call npm run build
if errorlevel 1 (
    echo [错误] 编译失败
    pause
    exit /b 1
)
echo.

REM 获取当前目录
set CURRENT_DIR=%cd%

REM 配置环境变量
echo [5/5] 配置环境变量...
echo.
echo 请按照以下步骤配置:
echo.
echo 1. 复制 .env.example 为 .env
echo    copy .env.example .env
echo.
echo 2. 编辑 .env 文件，填入您的配置:
echo    - ANTHROPIC_API_KEY: 您的Claude API密钥
echo    - SMTP配置: 邮件服务器设置
echo    - EMAIL_TO: 收件人邮箱
echo.
echo 3. 将以下配置添加到 %CLAUDE_DIR%\settings.json 的 "hooks" 字段:
echo.
echo {
echo   "hooks": {
echo     "Stop": [
echo       {
echo         "matcher": "",
echo         "hooks": [
echo           {
echo             "type": "command",
echo             "command": "node %CURRENT_DIR%\dist\index.js"
echo           }
echo         ]
echo       }
echo     ]
echo   }
echo }
echo.
echo ========================================
echo 安装完成！
echo ========================================
echo.
echo 下一步:
echo 1. 执行: copy .env.example .env
echo 2. 编辑 .env 文件配置API密钥和邮件设置
echo 3. 在Claude Code中配置钩子 (参考上面的JSON配置)
echo.

pause
