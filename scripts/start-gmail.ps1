#requires -Version 5.1

param(
    [ValidateRange(1, 65535)][int]$ApiPort = 5000,
    [ValidateRange(1, 65535)][int]$WebPort = 5173,
    [string]$DataDirectory = 'data/gmail',
    [switch]$CreateAdministrator,
    [switch]$ConfigureWeather
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jobs = @()
$installationLock = $null
$previousWeatherKey = $env:WEATHER_API_KEY

function Read-Secret([string]$Prompt) {
    $secret = Read-Host $Prompt -AsSecureString
    try {
        return ([System.Net.NetworkCredential]::new('', $secret)).Password
    }
    finally {
        $secret.Dispose()
    }
}

function Start-TallerOsJob([string]$Name, [string]$Executable, [string[]]$Arguments) {
    Start-Job -Name $Name -ArgumentList $root, $Executable, $Arguments -ScriptBlock {
        param([string]$WorkingDirectory, [string]$Command, [string[]]$CommandArguments)
        Set-Location -LiteralPath $WorkingDirectory
        & $Command @CommandArguments
        if ($LASTEXITCODE -ne 0) {
            throw "El proceso terminó con código $LASTEXITCODE."
        }
    }
}

Push-Location $root
try {
    if ($ApiPort -eq $WebPort) { throw 'La API y el frontend necesitan puertos distintos.' }
    Get-Command dotnet, node, npm -ErrorAction Stop | Out-Null
    $occupied = Get-NetTCPConnection -State Listen -LocalPort $ApiPort, $WebPort -ErrorAction SilentlyContinue
    if ($occupied) { throw "Puerto ocupado: $($occupied.LocalPort -join ', ')." }

    $storage = [IO.Path]::GetFullPath($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DataDirectory))
    [IO.Directory]::CreateDirectory($storage) | Out-Null
    try {
        $installationLock = [IO.File]::Open((Join-Path $storage 'start.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    }
    catch [IO.IOException] {
        throw "Ya hay otra instancia usando el directorio de TallerOS: $storage"
    }
    $runtime = Join-Path $storage 'runtime'
    dotnet publish src/TallerOs.Api/TallerOs.Api.csproj --output $runtime --nologo
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo publicar la API.' }
    if (!(Test-Path frontend/node_modules/vite/bin/vite.js)) {
        npm --prefix frontend ci
        if ($LASTEXITCODE -ne 0) { throw 'No se pudieron instalar las dependencias del frontend.' }
    }

    $assembly = Join-Path $runtime 'TallerOs.Api.dll'
    $env:DB_PATH = Join-Path $storage 'talleros.db'
    $env:DOCUMENT_DB_PATH = Join-Path $storage 'documents.db'
    $env:DOCUMENT_FILES_PATH = Join-Path $storage 'documents'
    $env:DEMO_MODE = 'false'
    $env:APP_BASE_URL = "http://127.0.0.1:$ApiPort"
    $env:ASPNETCORE_URLS = $env:APP_BASE_URL
    $env:TALLEROS_API_URL = $env:APP_BASE_URL
    $env:VITE_TALLEROS_GMAIL = 'true'
    $env:Logging__LogLevel__Default = 'Warning'
    Remove-Item Env:SMTP_PASSWORD -ErrorAction SilentlyContinue

    $gmail = (Read-Host 'Cuenta de Gmail remitente').Trim()
    if ($gmail -notmatch '^[^@\s]+@gmail\.com$') { throw 'Escribe una dirección personal de Gmail.' }
    $appPassword = (Read-Secret 'Contraseña de aplicación de Google') -replace '\s', ''
    if ($appPassword.Length -ne 16) { throw 'La contraseña de aplicación tiene 16 caracteres.' }
    if ($ConfigureWeather) {
        $env:WEATHER_API_KEY = (Read-Secret 'Clave de WeatherAPI (opcional)').Trim()
    }

    if (!(Test-Path -LiteralPath $env:DB_PATH) -or $CreateAdministrator) {
        $env:ADMIN_EMAIL = (Read-Host 'Correo del Administrador inicial').Trim()
        $env:ADMIN_PASSWORD = Read-Secret 'Contraseña del Administrador de TallerOS'
        try {
            dotnet $assembly bootstrap-admin
            if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el Administrador.' }
        }
        finally {
            Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
        }
    }

    $api = Start-TallerOsJob -Name API -Executable dotnet -Arguments @($assembly)
    $jobs += $api
    Remove-Item Env:WEATHER_API_KEY -ErrorAction SilentlyContinue
    $deadline = [DateTime]::UtcNow.AddSeconds(45)
    $health = $null
    do {
        if ($api.State -in 'Completed', 'Failed', 'Stopped') {
            Receive-Job -Job $api
            throw 'La API se detuvo durante el arranque.'
        }
        try { $health = Invoke-RestMethod "$env:APP_BASE_URL/health" -TimeoutSec 2 }
        catch { Start-Sleep -Milliseconds 400 }
    } until ($health.status -eq 'ok' -or [DateTime]::UtcNow -ge $deadline)
    if ($health.status -ne 'ok') { throw 'La API no respondió dentro del tiempo de arranque.' }
    $jobs += Start-TallerOsJob -Name Frontend -Executable node -Arguments @('frontend/node_modules/vite/bin/vite.js', 'frontend', '--port', "$WebPort", '--strictPort')

    $env:SMTP_HOST = 'smtp.gmail.com'
    $env:SMTP_PORT = '587'
    $env:SMTP_USE_TLS = 'true'
    $env:SMTP_USE_AUTHENTICATION = 'true'
    $env:SMTP_USER = $gmail
    $env:SMTP_FROM = $gmail
    $env:SMTP_PASSWORD = $appPassword
    $appPassword = $null
    try {
        $jobs += Start-TallerOsJob -Name Correo -Executable dotnet -Arguments @($assembly, 'send-mail', '--watch')
    }
    finally {
        Remove-Item Env:SMTP_PASSWORD -ErrorAction SilentlyContinue
    }

    Write-Host "TallerOS Web  http://127.0.0.1:$WebPort"
    Write-Host "API           $env:APP_BASE_URL"
    Write-Host 'Mantén abierta esta ventana para procesar la cola. Ctrl+C detiene TallerOS.'
    while ($true) {
        Receive-Job -Job $jobs
        $finished = $jobs | Where-Object State -in Completed, Failed, Stopped
        if ($finished) {
            throw "Terminó un proceso de TallerOS: $($finished.Name -join ', ')."
        }
        Start-Sleep -Seconds 1
    }
}
finally {
    $appPassword = $null
    Remove-Item Env:SMTP_PASSWORD, Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
    if ($null -eq $previousWeatherKey) { Remove-Item Env:WEATHER_API_KEY -ErrorAction SilentlyContinue }
    else { $env:WEATHER_API_KEY = $previousWeatherKey }
    if ($jobs) {
        Stop-Job -Job $jobs -ErrorAction SilentlyContinue
        Remove-Job -Job $jobs -Force
    }
    if ($installationLock) { $installationLock.Dispose() }
    Pop-Location
}
