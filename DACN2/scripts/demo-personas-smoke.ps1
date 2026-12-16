param([string]$BaseUrl = 'http://localhost:3012')

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$secrets = @{}
Get-Content -LiteralPath (Join-Path $root '.env.demo.personas') | ForEach-Object {
  $parts = $_.Split('=', 2)
  $secrets[$parts[0]] = $parts[1]
}
$actors = @(
  @('USER_A', 'mai.chi.phuoc.demo@example.com', 'DEMO_USER_A_PASSWORD', 'USER', 'demo-personas-v1-user-mai-chi-phuoc'),
  @('USER_B', 'nguyen.quang.huy.demo@example.com', 'DEMO_USER_B_PASSWORD', 'USER', 'demo-personas-v1-user-nguyen-quang-huy'),
  @('OWNER', 'tran.minh.quan.demo@example.com', 'DEMO_OWNER_PASSWORD', 'HOTEL_OWNER', 'demo-personas-v1-user-tran-minh-quan'),
  @('ADMIN', 'demo.admin@example.com', 'DEMO_ADMIN_PASSWORD', 'ADMIN', 'demo-personas-v1-user-admin')
)
$tokens = @{}
foreach ($actor in $actors) {
  $body = @{ identifier = $actor[1]; password = $secrets[$actor[2]] } | ConvertTo-Json -Compress
  $result = Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method Post -ContentType 'application/json' -Body $body
  if ($result.user.role -ne $actor[3]) { throw "Wrong role for $($actor[0])" }
  if ($result.user.id -ne $actor[4]) { throw "Wrong identity for $($actor[0])" }
  $token = if ($result.accessToken) { $result.accessToken } else { $result.tokens.accessToken }
  if (-not $token) { throw "Missing token for $($actor[0])" }
  $tokens[$actor[0]] = $token
  Write-Output "$($actor[0]): login PASS ($($result.user.id))"
}

function Assert-Status([string]$Label, [string]$Path, [string]$Actor, [int]$Expected) {
  try {
    $response = Invoke-WebRequest -Uri "$BaseUrl$Path" -Headers @{ Authorization = "Bearer $($tokens[$Actor])" } -UseBasicParsing
    $status = [int]$response.StatusCode
  } catch {
    $status = [int]$_.Exception.Response.StatusCode
  }
  if ($status -ne $Expected) { throw "$Label expected $Expected, got $status" }
  Write-Output "${Label}: $status PASS"
}
Assert-Status 'approved hotel' '/api/hotels/demo-personas-v1-hotel-danang' 'USER_A' 200
Assert-Status 'pending hotel hidden' '/api/hotels/demo-personas-v1-hotel-pending' 'USER_A' 403
Assert-Status 'own booking' '/api/bookings/demo-personas-v1-booking-a-completed' 'USER_A' 200
Assert-Status 'foreign booking denied' '/api/bookings/demo-personas-v1-booking-a-completed' 'USER_B' 403
Assert-Status 'future booking QR' '/api/bookings/demo-personas-v1-booking-a-future/confirmation' 'USER_A' 200
Assert-Status 'completed booking invoice' '/api/bookings/demo-personas-v1-booking-a-completed/invoice' 'USER_A' 200
Assert-Status 'completed booking review' '/api/reviews/bookings/demo-personas-v1-booking-a-completed' 'USER_A' 200
Assert-Status 'traveler conversations' '/api/conversations' 'USER_A' 200
Assert-Status 'owner bookings' '/api/owner/bookings' 'OWNER' 200
Assert-Status 'admin bookings' '/api/admin/bookings' 'ADMIN' 200
Assert-Status 'admin refunds' '/api/admin/refunds' 'ADMIN' 200
Assert-Status 'admin dashboard' '/api/admin/dashboard/summary' 'ADMIN' 200
