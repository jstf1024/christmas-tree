@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js，请先安装 Node.js 后重试。
  pause
  exit /b 1
)
echo 正在打包 Netlify 静态站点……
node "%~dp0build-netlify.js"
if errorlevel 1 (
  echo.
  echo 打包失败，请检查上方提示。
  pause
  exit /b 1
)
echo.
echo 打包完成。部署方式：
echo 1. 打开 https://app.netlify.com/drop ，把 netlify-drop.zip 或 netlify-bundle 文件夹拖入。
echo 2. 更新同一站点可在仓库目录运行：npx netlify-cli deploy --prod --dir=netlify-bundle
pause