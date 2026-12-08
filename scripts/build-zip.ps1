# Windows version: builds dist\cairnkeep-<version>.zip with only the extension's files.
# Run from the repository root in PowerShell:  powershell -ExecutionPolicy Bypass -File scripts\build-zip.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$version = (Get-Content extension\manifest.json -Raw | ConvertFrom-Json).version
New-Item -ItemType Directory -Force dist | Out-Null
$out = "dist\cairnkeep-$version.zip"
if (Test-Path $out) { Remove-Item $out }
Compress-Archive -Path extension\* -DestinationPath $out
Write-Host "Built $out"
