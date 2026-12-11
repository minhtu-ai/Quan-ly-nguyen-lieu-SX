@echo off
cd /d "%~dp0"
title CAP NHAT WEB APP TU DONG (GITHUB - VERCEL - APPS SCRIPT)

echo ====================================================================
echo   1. KIEM TRA VA DONG GOI CODE (BUILD TEST)...
echo ====================================================================
call npm run build
if errorlevel 1 (
    echo.
    echo [LOI] Code bi loi cu phap! Huy qua trinh cap nhat.
    pause
    exit /b 1
)

echo.
echo ====================================================================
echo   2. KIEM TRA THAY DOI TREN GIT...
echo ====================================================================
git status -s
echo.
set /p MSG="Nhap ghi chu cap nhat (hoac nhan Enter de dung ngay gio): "
if "%MSG%"=="" set MSG=Cap nhat Web App %date% %time%

git add -A
git commit -m "%MSG%"
echo.
echo ====================================================================
echo   3. DAY CODE LEN GITHUB (VERCEL SE TU DONG CAP NHAT SAU ~30 GIAY)...
echo ====================================================================
git push -u origin main
if errorlevel 1 (
    echo.
    echo [CHU Y] Neu duoc hoi dang nhap lan dau:
    echo   - Username: minhtu-ai
    echo   - Password: dan ma GitHub Token (ghp_...)
    echo.
    pause
    exit /b 1
)

echo.
echo ====================================================================
echo   4. CAP NHAT GOOGLE APPS SCRIPT (TU DONG QUA CLASP)...
echo ====================================================================
if exist "%USERPROFILE%\.clasprc.json" (
    call npm run gas:update -- "%MSG%"
) else (
    echo [BO QUA] Chua dang nhap clasp. Chay "npx clasp login" 1 lan de bat tu dong.
)

echo.
echo ====================================================================
echo   THANH CONG!
echo   - GitHub & Vercel se tu dong cap nhat ban moi sau khoang 30 giay.
echo   - Google Apps Script (backend Google Sheets) da dong bo ban moi.
echo   Moi nguoi chi can tai lai trang (F5) la co ban moi nhat!
echo ====================================================================
pause
