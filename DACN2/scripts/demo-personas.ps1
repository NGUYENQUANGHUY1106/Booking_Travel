param(
  [ValidateSet('migrate', 'dry-run', 'seed', 'verify', 'api', 'web', 'mobile')]
  [string]$Action = 'dry-run',
  [string]$AsOfDate = '',
  [string]$LanIp = ''
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$envFile = Join-Path $root '.env'
if (-not (Test-Path -LiteralPath $envFile)) { throw 'Missing DACN2/.env' }
$line = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
if (-not $line) { throw 'DATABASE_URL is missing from DACN2/.env' }
$original = $line.Substring(13).Trim('"')
$uri = [UriBuilder]$original
if ($uri.Host -notin @('localhost', '127.0.0.1', '::1')) { throw 'Only local PostgreSQL is supported for demo personas' }
$uri.Path = '/booking_travel_demo_personas'
$env:DATABASE_URL = $uri.Uri.AbsoluteUri
$env:NODE_ENV = 'development'
$env:LOCAL_MEDIA_DIR = Join-Path $root '.local-media/demo-personas'
if ($AsOfDate) { $env:DEMO_AS_OF_DATE = $AsOfDate }
Write-Output "Demo target: $($uri.Host)/booking_travel_demo_personas; action=$Action"
Push-Location $root
try {
  if ($Action -eq 'migrate') {
    npm.cmd run prisma:generate
    if ($LASTEXITCODE -ne 0) { throw 'Prisma generate failed' }
    npm.cmd run prisma:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Prisma migrate failed' }
  } elseif ($Action -eq 'api') {
    $env:API_PORT = '3012'
    npm.cmd run dev:api
    if ($LASTEXITCODE -ne 0) { throw 'Demo API failed' }
  } elseif ($Action -eq 'web') {
    $env:EXPO_PUBLIC_API_BASE_URL = 'http://localhost:3012/api'
    $env:EXPO_PUBLIC_SOCKET_URL = 'http://localhost:3012'
    npm.cmd run web
    if ($LASTEXITCODE -ne 0) { throw 'Demo web failed' }
  } elseif ($Action -eq 'mobile') {
    $parsedIp = $null
    if (-not [System.Net.IPAddress]::TryParse($LanIp, [ref]$parsedIp) -or
        $parsedIp.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
        [System.Net.IPAddress]::IsLoopback($parsedIp)) {
      throw 'Mobile demo requires -LanIp with the computer LAN IPv4 address'
    }
    $env:EXPO_PUBLIC_API_BASE_URL = "http://${LanIp}:3012/api"
    $env:EXPO_PUBLIC_SOCKET_URL = "http://${LanIp}:3012"
    Write-Output "Demo Expo API: $env:EXPO_PUBLIC_API_BASE_URL"
    npm.cmd run dev:mobile
    if ($LASTEXITCODE -ne 0) { throw 'Demo mobile failed' }
  } else {
    node apps/booking-travel-be/prisma/demo-personas.cjs "--$Action"
    if ($LASTEXITCODE -ne 0) { throw "Demo $Action failed" }
  }
} finally {
  Pop-Location
}
