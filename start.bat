@echo off
rem Uruchamia prototyp mObywatel lokalnie na http://127.0.0.1:8790/aplikacja (podglad wersji z Cloudflare)
cd /d "%~dp0"
set "PYTHONDONTWRITEBYTECODE=1"
set "PORT_APP=%1"
if "%PORT_APP%"=="" set "PORT_APP=8790"
start "" "http://127.0.0.1:%PORT_APP%/aplikacja"
python serwer\server.py %PORT_APP%
pause
