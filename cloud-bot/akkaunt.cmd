@echo off
cd /d "%~dp0"
call npm install --no-audit --no-fund --loglevel=error
node akkaunt.mjs
echo.
echo Oynani yopish uchun biror tugmani bosing.
pause
