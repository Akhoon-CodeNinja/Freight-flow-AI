@echo off
title FreightFlow AI - FastAPI Backend (Port 8000)
set "PATH=C:\Users\STUDENT\AppData\Local\Programs\Python\Python312;C:\Users\STUDENT\AppData\Local\Programs\Python\Python312\Scripts;%PATH%"
cd /d "%~dp0backend"
echo Starting FreightFlow AI Backend on http://127.0.0.1:8000 ...
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
pause
