# Starts the FICO configuration guide at http://localhost:8010
# First run builds everything; later runs just start it.
$ErrorActionPreference = 'Stop'
$guide = $PSScriptRoot

if (-not (Test-Path "$guide\backend\.venv")) {
    python -m venv "$guide\backend\.venv"
    & "$guide\backend\.venv\Scripts\python.exe" -m pip install -r "$guide\backend\requirements.txt"
}
if (-not (Test-Path "$guide\frontend\dist")) {
    Push-Location "$guide\frontend"
    npm install
    npm run build
    Pop-Location
}

Start-Process "http://localhost:8010"
& "$guide\backend\.venv\Scripts\python.exe" -m uvicorn main:app --port 8010 --app-dir "$guide\backend"
