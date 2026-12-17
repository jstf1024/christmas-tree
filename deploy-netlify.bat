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
echo [2/2] 正在调用 Netlify CLI 部署 netlify-bundle\ 到线上（首次会弹出浏览器登录授权，不经过 GitHub）...
where netlify >nul 2>&1
if %errorlevel%==0 (
  netlify deploy --prod --dir=netlify-bundle
) else (
  npx --yes netlify-cli deploy --prod --dir=netlify-bundle
)
if errorlevel 1 (
  echo.
  echo ⚠️  自动部署未完成。你也可以直接打开 https://app.netlify.com/drop 把 netlify-drop.zip 或 netlify-bundle 文件夹拖进去！
)
pause
