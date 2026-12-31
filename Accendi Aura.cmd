@echo off
rem Doppio clic: pubblica il server di Aura, un passo alla volta. Prima di cambiare qualcosa online chiede.
rem Che cosa fa e' scritto in server/scripts/accendi.mjs e nel README della cartella server.
title Accendi Aura
cd /d "%~dp0server"
where node >nul 2>nul || (echo Manca Node.js: scarica la versione LTS da https://nodejs.org, installala e riprova. & pause & exit /b 1)
(call npm run --silent accendi & echo. & pause & exit /b)
