@echo off
cd /d "%~dp0..\zoho-theme"
set PATH=E:\CG_Handoff_Naresh\Zoho_Commerce_Theme\_tools\zip-shim;%PATH%
zcommerce theme dev --port 3100 --livereload-off
