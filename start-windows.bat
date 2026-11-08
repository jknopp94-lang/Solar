@echo off
REM Startet das Lead-Portal lokal und macht es im WLAN erreichbar (z. B. fuers Handy).
cd /d "%~dp0"
where npm >/dev/null 2>/dev/null || (echo Node.js fehlt - bitte von https://nodejs.org installieren ^(Version 22 oder neuer^). & pause & exit /b 1)
if not exist .env.local (
  echo ADMIN_PASSWORD=solar-test> .env.local
  echo SESSION_SECRET=local-%RANDOM%%RANDOM%%RANDOM%%RANDOM%%RANDOM%%RANDOM%>> .env.local
  echo .env.local angelegt - Admin-Passwort: solar-test
)
echo.
echo Abhaengigkeiten werden installiert (beim ersten Mal 1-2 Minuten) ...
call npm install || (pause & exit /b 1)
echo.
echo ============================================================
echo  Auf dem Handy (gleiches WLAN) eine dieser Adressen oeffnen:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=1" %%b in ("%%a") do echo    http://%%b:3000
echo  Admin-Bereich: /admin   Passwort: siehe .env.local
echo  Beenden: Strg+C
echo ============================================================
echo.
call npm run dev -- -H 0.0.0.0
pause
