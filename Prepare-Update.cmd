@echo off
setlocal
set "dest=%TEMP%\Sidekick-Update-%RANDOM%-%RANDOM%"
git clone --branch main https://github.com/mynameischrisjohnson22-dev/study-sidekick.git "%dest%" || goto fail
cd /d "%dest%" || goto fail
for %%D in (app backend public .github) do (
  xcopy "%~dp0%%D" "%dest%\%%D" /E /I /Y /H /Q || goto fail
)
copy /Y "%~dp0README.md" . >nul || goto fail
copy /Y "%~dp0HOSTING.md" . >nul || goto fail
type "%~dp0.gitignore" >> .gitignore
git add app backend public .github README.md HOSTING.md .gitignore || goto fail
git diff --cached --stat
echo Review the changes in %dest%
choice /M "Commit and push this hosted version to your public main branch"
if errorlevel 2 exit /b
git commit -m "Add Railway hosted AI and Windows client v1.1.0" || goto fail
git push origin main || goto fail
echo Next, open Railway and follow HOSTING.md.
pause
exit /b 0
:fail
echo Update stopped. Check the output above.
pause
exit /b 1
