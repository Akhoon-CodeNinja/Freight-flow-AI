@echo off
title FreightFlow AI - React Vite Frontend (Port 5173)
set "PATH=C:\Users\STUDENT\AppData\Local\Programs\nodejs;%PATH%"
cd /d "%~dp0frontend"
echo Starting FreightFlow AI Frontend on http://localhost:5173 ...
npm.cmd run dev
pause
