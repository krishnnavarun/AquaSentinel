@echo off
echo ===================================================
echo   AquaSentinel - Push to GitHub Utility
echo ===================================================
echo.

:: Check if git is installed
where git >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Git is not installed or not in your system PATH.
    echo Please install Git and try again.
    pause
    exit /b
)

:: Initialize git repository if not already done
if not exist .git (
    echo [INFO] Initializing Git repository...
    git init
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to initialize Git repository.
        pause
        exit /b
      )
) else (
    echo [INFO] Git repository already initialized.
)

:: Set remote URL
echo [INFO] Configuring remote origin to: https://github.com/krishnnavarun/AquaSentinel.git
git remote remove origin >nul 2>nul
git remote add origin https://github.com/krishnnavarun/AquaSentinel.git
if %errorlevel% neq 0 (
    echo [ERROR] Failed to add remote origin.
    pause
    exit /b
)

:: Rename branch to main
git branch -M main

:: Add files
echo [INFO] Staging files...
:: Clean git cache to apply .gitignore to already tracked files
git rm -r --cached . >nul 2>nul
git add .
if %errorlevel% neq 0 (
    echo [ERROR] Failed to stage files.
    pause
    exit /b
)

:: Create Commit
echo.
set "commit_msg=Update: AquaSentinel water network AI SCADA dashboard"
set /p "user_msg=Enter commit message (or press ENTER for default): "
if not "%user_msg%"=="" set "commit_msg=%user_msg%"

echo [INFO] Committing changes...
git commit -m "%commit_msg%"
if %errorlevel% neq 0 (
    echo [WARNING] Commit failed. This might happen if there are no new changes to commit.
)

:: Push to origin main
echo [INFO] Pushing code to GitHub...
echo [NOTE] A GitHub login window may pop up if you are not authenticated.
git push -u origin main
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Failed to push code to GitHub.
    echo Please check if:
    echo 1. The repository https://github.com/krishnnavarun/AquaSentinel exists and is empty.
    echo 2. You have write permissions for this repository.
    echo 3. You are authenticated in git.
    echo.
    pause
    exit /b
)

echo.
echo ===================================================
echo   [SUCCESS] Code pushed successfully to GitHub!
echo ===================================================
echo.
pause
