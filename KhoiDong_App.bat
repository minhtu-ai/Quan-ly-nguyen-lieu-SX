@echo off
cd /d "%~dp0"
title KHOI DONG APP LOCAL - QUAN LY NGUYEN LIEU SAN XUAT
echo Dang khoi dong Web App tai http://localhost:3001 ...
start "" http://localhost:3001
node server.js
pause
