@echo off
title Hospital Pharmacy Module (HospAI)
echo ===================================================
echo Starting Hospital Pharmacy Module Stack
echo ===================================================

cd /d "%~dp0"

echo [1/3] Applying database migrations...
cd backend
call .venv\Scripts\python.exe -m alembic upgrade head
if %ERRORLEVEL% NEQ 0 (
    echo Warning: Migration check completed with code %ERRORLEVEL%. Continuing...
)

echo [2/3] Launching FastAPI Backend on http://127.0.0.1:8000 ...
start "Pharmacy Backend (FastAPI)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000 --reload"

echo [3/3] Launching React Vite Frontend on http://127.0.0.1:5173 ...
start "Pharmacy Frontend (Vite)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 3 /nobreak >nul
echo Opening application in default browser...
start http://localhost:5173

echo ===================================================
echo Both Backend (port 8000) and Frontend (port 5173) are running.
echo Keep the terminal windows open while using the application.
echo ===================================================
pause
