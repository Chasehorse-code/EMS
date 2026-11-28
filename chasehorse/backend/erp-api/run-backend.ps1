Set-Location $PSScriptRoot

# Free port 8080 if an old instance is already running
$port = if ($env:PORT) { [int]$env:PORT } else { 8080 }
$busyProc = (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
if ($busyProc) {
    Write-Host "Stopping existing process on port $port (PID: $busyProc)..."
    Stop-Process -Id $busyProc -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
}

$envFile = Join-Path $PSScriptRoot ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith('#')) {
            $parts = $line -split '=', 2
            if ($parts.Length -eq 2) {
                $key = $parts[0].Trim()
                $val = $parts[1].Trim()
                [System.Environment]::SetEnvironmentVariable($key, $val, 'Process')
            }
        }
    }
}
$env:MAVEN_OPTS = "-Xmx384m -Xms64m"
mvn spring-boot:run
