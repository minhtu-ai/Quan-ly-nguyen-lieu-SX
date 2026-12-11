@echo off
cd /d "%~dp0"
title DANG NHAP GITHUB 1 LAN
echo ====================================================================
echo   LUU DANG NHAP GITHUB 1 LAN DE BAT TU DONG CAP NHAT
echo ====================================================================
echo.
git config --global credential.helper store
set "TOKEN="
set /p TOKEN="Chuot phai dan ma GitHub Token (ghp_...) roi nhan Enter: "
if "%TOKEN%"=="" (
    echo [LOI] Ban chua dan ma Token!
    pause
    exit /b 1
)

echo https://minhtu-ai:%TOKEN%@github.com> "%USERPROFILE%\.git-credentials"
echo.
echo Dang kiem tra va day code moi nhat len GitHub...
git push -u origin main --no-verify
if errorlevel 1 goto FAIL

echo.
echo ====================================================================
echo   THANH CONG! Da luu ma Token vinh vien tren may tinh nay.
echo   Vercel se tu dong cap nhat ban moi sau khoang 30 giay.
echo   Tu lan sau tro di, he thong se TU DONG day code 100%%!
echo ====================================================================
pause
exit /b 0

:FAIL
echo.
echo [LOI] Khong day duoc len GitHub. Hay kiem tra lai ma Token ghp_...
pause
exit /b 1
