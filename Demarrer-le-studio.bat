@echo off
rem Windows : double-cliquer pour demarrer le studio en local.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Installe la version LTS puis relance ce fichier.
  start "" "https://nodejs.org/fr/download"
  pause
  exit /b 1
)
node scripts\launch.mjs
pause
