@echo off
chcp 65001 >nul
cd /d "%~dp0"
title LINKFLOW 智慧物流中心数字孪生大屏

if not exist "dist\index.html" (
    if not exist "node_modules\.bin\vite.cmd" (
        echo [提示] 正在安装项目依赖...
        call npm ci
        if errorlevel 1 (
            echo [错误] 安装失败，请检查 Node.js 与网络连接。
            pause
            exit /b 1
        )
    )
    echo [提示] 尚未检测到构建产物，正在执行 npm run build...
    call npm run build
    if errorlevel 1 (
        echo [错误] 构建失败，请检查 Node.js 环境。
        pause
        exit /b 1
    )
)

echo 正在启动本地服务 http://127.0.0.1:4173 ...
python serve.py 4173
pause
