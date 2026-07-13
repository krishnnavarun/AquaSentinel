@echo off
echo ===================================================
echo   AquaSentinel - Local Startup Utility
echo ===================================================
echo.

echo [INFO] Starting FastAPI Backend (Port 8000)...
start "AquaSentinel Backend" cmd /k "cd server && pip install -r requirements.txt && python -m uvicorn main:app --reload --port 8000"

echo [INFO] Starting React Client (Port 5173)...
start "AquaSentinel Client" cmd /k "cd client && npm install && npm run dev"

echo.
echo ===================================================
echo   [SUCCESS] Backend and Client servers launched!
echo   - Backend API: http://localhost:8000
echo   - Frontend Client: http://localhost:5173
echo ===================================================
echo.
pause
