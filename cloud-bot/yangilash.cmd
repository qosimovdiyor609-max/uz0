@echo off
cd /d "%~dp0"
call npx --yes vercel deploy --prod --yes
echo.
echo Tayyor! Claude'ga yozing.
pause
