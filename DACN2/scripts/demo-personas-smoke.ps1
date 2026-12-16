param([string]$BaseUrl = 'http://localhost:3012')

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$secrets = @{}
Get-Content -LiteralPath (Join-Path $root '.env.demo.personas') | ForEach-Object {
  $parts = $_.Split('=', 2)
  $secrets[$parts[0]] = $parts[1]
}
$actors = @(
  @('USER_A', 'mai.chi.phuoc.booking@example.com', 'DEMO_USER_A_PASSWORD', 'USER', 'demo-personas-v1-user-mai-chi-phuoc'),
  @('USER_B', 'nguyen.quang.huy.booking@example.com', 'DEMO_USER_B_PASSWORD', 'USER', 'demo-personas-v1-user-nguyen-quang-huy'),
  @('OWNER', 'tran.minh.quan.booking@example.com', 'DEMO_OWNER_PASSWORD', 'HOTEL_OWNER', 'demo-personas-v1-user-tran-minh-quan'),
  @('ADMIN', 'quantri.booking@example.com', 'DEMO_ADMIN_PASSWORD', 'ADMIN', 'demo-personas-v1-user-admin')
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
foreach ($index in 0..2) {
  $oldEmail = @('mai.chi.phuoc.demo@example.com', 'nguyen.quang.huy.demo@example.com', 'tran.minh.quan.demo@example.com')[$index]
  $body = @{ identifier = $oldEmail; password = $secrets[$actors[$index][2]] } | ConvertTo-Json -Compress
  try {
    Invoke-WebRequest -Uri "$BaseUrl/api/auth/login" -Method Post -ContentType 'application/json' -Body $body -UseBasicParsing | Out-Null
    throw "Old email still logs in for $($actors[$index][0])"
  } catch {
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) {
      Write-Output "$($actors[$index][0]): old email denied 401 PASS"
    } else { throw }
  }
}
$publicHotels = Invoke-RestMethod -Uri "$BaseUrl/api/hotels"
if ($publicHotels.Count -ne 12 -or @($publicHotels | Select-Object -ExpandProperty city -Unique).Count -ne 12) {
  throw "Expected 12 public hotels in 12 cities; got $($publicHotels.Count)"
}
Write-Output 'public hotels: 12 cities / 12 properties PASS'
$manifest = Get-Content -LiteralPath (Join-Path $root '.local-media/demo-personas-manifest.json') -Raw | ConvertFrom-Json
$checkIn = (Get-Date $manifest.asOf).AddDays(4).ToString('yyyy-MM-dd')
$checkOut = (Get-Date $manifest.asOf).AddDays(6).ToString('yyyy-MM-dd')
foreach ($hotelKey in @('hanoi', 'cantho')) {
  $city = ($publicHotels | Where-Object { $_.id -eq "demo-personas-v1-hotel-$hotelKey" } | Select-Object -First 1).city
  if (-not $city) { throw "Missing public hotel $hotelKey" }
  $url = "$BaseUrl/api/hotels/search?destination=$([uri]::EscapeDataString($city))&checkIn=$checkIn&checkOut=$checkOut&adults=2&children=0&rooms=1"
  $result = Invoke-RestMethod -Uri $url
  if ($result.items.Count -lt 1) { throw "Search returned no hotel in $city" }
  Write-Output "search ${city}: $($result.items.Count) property PASS"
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
Assert-Status 'owner hotel' '/api/owner/hotels/demo-personas-v1-hotel-danang' 'OWNER' 200
Assert-Status 'other owner hotel denied' '/api/owner/hotels/demo-personas-v1-hotel-hanoi' 'OWNER' 403
Assert-Status 'admin bookings' '/api/admin/bookings' 'ADMIN' 200
Assert-Status 'admin refunds' '/api/admin/refunds' 'ADMIN' 200
Assert-Status 'admin dashboard' '/api/admin/dashboard/summary' 'ADMIN' 200
Assert-Status 'admin hotel reports' '/api/admin/hotel-reports' 'ADMIN' 200
Assert-Status 'admin review reports' '/api/admin/content-reports' 'ADMIN' 200
Assert-Status 'admin analytics' '/api/admin/analytics' 'ADMIN' 200
$quoteBody = @{
  roomId = 'demo-personas-v1-room-hanoi-1'
  checkIn = $checkIn
  checkOut = $checkOut
  adults = 2
  children = 0
  roomCount = 1
} | ConvertTo-Json -Compress
$quote = Invoke-RestMethod -Uri "$BaseUrl/api/bookings/quote" -Method Post -ContentType 'application/json' -Headers @{ Authorization = "Bearer $($tokens['USER_A'])" } -Body $quoteBody
if (-not $quote) { throw 'Quote response missing' }
Write-Output 'future booking quote: 200 PASS'
