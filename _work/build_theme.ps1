# Builds the upload-ready Zoho theme zip from zoho-theme\ using Zoho's own CLI
# (validation, asset fingerprinting, minification). Output: zoho-theme\chennai.zip
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$tools = 'E:\CG_Handoff_Naresh\Zoho_Commerce_Theme\_tools'
$env:PATH = (Join-Path $tools 'zip-shim') + ';' + $env:PATH
$theme = Join-Path $root 'zoho-theme'
$link = Join-Path $theme 'node_modules'
if (-not (Test-Path $link)) {
  $cliModules = Join-Path (npm root -g) '@zohofinance\commerce\node_modules'
  New-Item -ItemType Junction -Path $link -Target $cliModules | Out-Null
}
Push-Location $theme
try {
  zcommerce theme build
  $zip = Join-Path (Get-Location) 'zoho-theme.zip'
  if (Test-Path $zip) {
    Move-Item -Force $zip (Join-Path (Get-Location) 'chennai.zip')
    Write-Host ("`nReady to upload: {0}\chennai.zip" -f (Get-Location)) -ForegroundColor Green
  } else { Write-Host 'Build did not produce a zip - see messages above.' -ForegroundColor Red; exit 1 }
} finally { Pop-Location }
