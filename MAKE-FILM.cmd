@echo off
rem Double-click to record the explainer film in 4K and join it with the voice and music.
rem One block, so that an update of this file while it runs does no harm.
(
cd /d "%~dp0"
title Making the warehouse film
echo Getting the latest version...
git pull --ff-only
if not exist node_modules\playwright-core call npm i --no-save playwright-core ffmpeg-static
if not exist node_modules\ffmpeg-static\ffmpeg.exe node node_modules\ffmpeg-static\install.js
node tools\film\make.mjs
echo.
pause
exit /b
)
