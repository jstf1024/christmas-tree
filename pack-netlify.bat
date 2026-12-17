@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [1/2] 正在打包静态站点与 photos.json 到 netlify-bundle\ 与 netlify-drop.zip ...
node build-netlify.js
if errorlevel 1 (
  echo ❌ 打包失败，请检查上方报错。
  pause
  exit /b 1
)
echo.
echo [2/2] 如果你要用网页拖拽部署：
echo       打开 https://app.netlify.com/drop ，直接把 netlify-drop.zip 或 netlify-bundle 文件夹拖进去即可！
echo       (如需用命令行自动部署，请运行 deploy-netlify.bat)
echo.
explorer /select,"%~dp0netlify-drop.zip"
pause
