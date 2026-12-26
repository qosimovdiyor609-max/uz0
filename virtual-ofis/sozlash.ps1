# uz0 Virtual Ofis: Vercel'ga joylash (bepul). Parol va kalitlar faqat shu oynada kiritiladi.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host "`n=== uz0 Virtual Ofis - sozlash ===`n" -ForegroundColor Cyan

npx --yes vercel link --yes --project virtual-ofis
if ($LASTEXITCODE -ne 0) { throw "Vercel loyihasiga ulanib bo'lmadi" }
$envList = (cmd /c "npx --yes vercel env ls production 2>&1") -join "`n"

function Set-Value($name, $value) {
    cmd /c "npx --yes vercel env rm $name production --yes >nul 2>&1"
    $value.Trim() | npx --yes vercel env add $name production
    if ($LASTEXITCODE -ne 0) { throw "$name saqlanmadi" }
}
function Read-Secret($prompt) {
    $s = Read-Host $prompt -AsSecureString
    $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringAuto($p) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}
function From-EnvFile($path, $name) {
    if (-not (Test-Path $path)) { return $null }
    $line = Get-Content $path | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
    if (-not $line) { return $null }
    return ($line -replace "^$name=", '').Trim('"')
}

# Ma'lumotlar bazasi: bot-yaratuvchi'dagi Upstash bazasidan foydalanamiz (kalitlar "vo:" bilan ajratilgan).
if ($envList -notmatch 'KV_REST_API_URL') {
    $kvFile = Join-Path $PSScriptRoot '..\bot-yaratuvchi\.env.local'
    if (-not (Test-Path $kvFile)) { Push-Location (Join-Path $PSScriptRoot '..\bot-yaratuvchi'); cmd /c "npx --yes vercel env pull .env.local --yes >nul 2>&1"; Pop-Location }
    $kvUrl = From-EnvFile $kvFile 'KV_REST_API_URL'
    $kvTok = From-EnvFile $kvFile 'KV_REST_API_TOKEN'
    if (-not $kvUrl -or -not $kvTok) { throw "Bazani topib bo'lmadi: bot-yaratuvchi papkasida sozlash.cmd ni avval ishga tushiring" }
    Set-Value 'KV_REST_API_URL' $kvUrl
    Set-Value 'KV_REST_API_TOKEN' $kvTok
    Write-Host "Ma'lumotlar bazasi ulandi." -ForegroundColor Green
}

Write-Host "`n(Bo'sh qoldirsangiz, eskisi o'zgarmaydi. Yozganingiz ekranda ko'rinmaydi.)" -ForegroundColor Yellow
$pw = Read-Secret "1) Panelga kirish paroli (kamida 6 belgi)"
if (-not [string]::IsNullOrWhiteSpace($pw)) {
    if ($pw.Trim().Length -lt 6) { throw "Parol kamida 6 belgi bo'lsin" }
    Set-Value 'PANEL_PASSWORD' $pw
} elseif ($envList -notmatch 'PANEL_PASSWORD') { throw "Birinchi marta parol kiritish shart" }

$owner = Read-Host "2) Xodimlar sizni nima deb chaqirsin (masalan: Diyorbek aka)"
if (-not [string]::IsNullOrWhiteSpace($owner)) { Set-Value 'OWNER_NAME' $owner }

$groq = Read-Secret "3) Groq API kaliti (bo'sh qoldirsangiz, Jarves'nikini olaman)"
if ([string]::IsNullOrWhiteSpace($groq) -and $envList -notmatch 'GROQ_API_KEY') {
    $jf = Join-Path $PSScriptRoot '..\uz0-bot\.env.local'
    if (-not (Test-Path $jf)) { Push-Location (Join-Path $PSScriptRoot '..\uz0-bot'); cmd /c "npx --yes vercel env pull .env.local --yes >nul 2>&1"; Pop-Location }
    $groq = From-EnvFile $jf 'GROQ_API_KEY'
    if ($groq) { Write-Host "Jarves'ning Groq kaliti olindi." -ForegroundColor Green }
}
if (-not [string]::IsNullOrWhiteSpace($groq)) { Set-Value 'GROQ_API_KEY' $groq }

$uz = Read-Secret "4) Uzum seller API tokeni (seller.uzum.uz -> Sozlamalar -> API; bo'sh = keyin)"
if (-not [string]::IsNullOrWhiteSpace($uz)) { Set-Value 'UZUM_API_TOKEN' $uz }

$tg = Read-Secret "5) Ertalabki hisobot uchun Telegram bot tokeni (bo'sh = keyin)"
if (-not [string]::IsNullOrWhiteSpace($tg)) {
    if ($tg.Trim() -notmatch '^\d{6,12}:[A-Za-z0-9_-]{30,}$') { throw "Bu bot tokeniga o'xshamaydi" }
    Set-Value 'TG_BOT_TOKEN' $tg
    $chat = Read-Host "   Sizning Telegram ID raqamingiz"
    if ($chat.Trim() -notmatch '^-?\d{5,15}$') { throw "ID faqat raqam" }
    Set-Value 'TG_CHAT_ID' $chat
    Write-Host "   Eslatma: o'sha botga Telegramda bir marta /start bosing." -ForegroundColor Yellow
}

foreach ($k in 'CRON_SECRET', 'SESSION_SALT') {
    if ($envList -notmatch $k) {
        $bytes = New-Object byte[] 24
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        Set-Value $k ([Convert]::ToBase64String($bytes) -replace '[+/=]', 'x')
    }
}

$out = npx --yes vercel deploy --prod --yes
if ($LASTEXITCODE -ne 0) { throw "Joylash muvaffaqiyatsiz" }
$url = ($out | Where-Object { $_ -match '^https://' } | Select-Object -Last 1).Trim()
$inspect = (cmd /c "npx --yes vercel inspect $url 2>&1") -join "`n"
$prod = [regex]::Matches($inspect, 'https://[a-z0-9-]+\.vercel\.app') | ForEach-Object { $_.Value } | Sort-Object Length | Select-Object -First 1
if (-not $prod) { $prod = 'https://virtual-ofis.vercel.app' }
Write-Host "`nTayyor! Panel: $prod" -ForegroundColor Green
Write-Host "Telefonda ham shu manzilni oching va parolni kiriting. Claude'ga 'tayyor' deb yozing." -ForegroundColor Green
Start-Process $prod
