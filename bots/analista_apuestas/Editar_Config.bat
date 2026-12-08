@echo off
if not exist "%~dp0config.json" copy "%~dp0config.example.json" "%~dp0config.json" >nul
notepad "%~dp0config.json"
