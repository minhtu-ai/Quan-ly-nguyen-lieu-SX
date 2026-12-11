@echo off
cd /d "%~dp0"
title DANG NHAP GITHUB 1 LAN (KHONG CAN .NET)
echo ====================================================================
echo   LUU DANG NHAP GITHUB 1 LAN DE BAT TU DONG CAP NHAT
echo ====================================================================
git config --global credential.helper store
echo.
echo Hay nhap:
echo   - Username: minhtu-ai
echo   - Password: dan ma GitHub Token (ghp_...) roi nhan Enter
echo               (Luu y: luc dan se khong hien ky tu, cu nhan Enter!)
echo.
git push -u origin main --no-verify
echo.
if errorlevel 1 (
    echo [LOI] Chua day duoc len GitHub. Kiem tra lai ma Token (ghp_...)!
) else (
    echo ====================================================================
    echo   THANH CONG! Git da luu ma Token vinh vien tren may nay.
    echo   Vercel se tu dong cap nhat ban moi sau ~30 giay.
    echo   Tu lan sau tro di, he thong se TU DONG day code 100%%!
    echo ====================================================================
)
pause
