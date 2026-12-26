# uz0 Virtual Ofis: Vercel'ga joylash (bepul). Parol va kalitlar faqat shu oynada kiritiladi.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host "`n=== uz0 Virtual Ofis - sozlash ===`n" -ForegroundColor Cyan

npx --yes vercel link --yes --project virtual-ofis
if ($LASTEXITCODE -ne 0) { throw "Vercel loyihasiga ulanib bo'lmadi" }
$envList = (cmd /c "npx --yes vercel env ls production 2>&1") -join "`n"

function Set-Value($name, $value) {
    cmd /c "npx --yes vercel env rm $name production --yes >nul 2>&1"
    $value.Trim() | npx --yes vercel env add $name --environment=production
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
function Pull-Prod($folder) {
    $tmp = Join-Path $env:TEMP ("vo-" + [guid]::NewGuid().ToString() + ".env")
    Push-Location (Join-Path $PSScriptRoot $folder)
    cmd /c "npx --yes vercel env pull `"$tmp`" --environment=production --yes >nul 2>&1"
    Pop-Location
    return $tmp
}
if ($envList -notmatch 'KV_REST_API_URL|UPSTASH_REDIS_REST_URL') {
    Write-Host "Ma'lumotlar bazasini ulayapman..." -ForegroundColor Cyan
    $tmp = Pull-Prod '..\bot-yaratuvchi'
    $kvUrl = From-EnvFile $tmp 'KV_REST_API_URL'; if (-not $kvUrl) { $kvUrl = From-EnvFile $tmp 'UPSTASH_REDIS_REST_URL' }
    $kvTok = From-EnvFile $tmp 'KV_REST_API_TOKEN'; if (-not $kvTok) { $kvTok = From-EnvFile $tmp 'UPSTASH_REDIS_REST_TOKEN' }
    Remove-Item $tmp -ErrorAction SilentlyContinue
    if ($kvUrl -notmatch '^https://' -or $kvTok -match 'SENSITIVE') { $kvUrl = $null }
    if ($kvUrl -and $kvTok) {
        Set-Value 'KV_REST_API_URL' $kvUrl
        Set-Value 'KV_REST_API_TOKEN' $kvTok
        Write-Host "Ma'lumotlar bazasi ulandi." -ForegroundColor Green
    } else {
        Write-Host "`nBazani avtomatik ulab bo'lmadi. Brauzerda: virtual-ofis -> Storage -> 'upstash-kv-fuchsia-pocket' ni tanlab 'Connect' bosing," -ForegroundColor Yellow
        Write-Host "keyin shu sozlash.cmd ni qayta ishga tushiring." -ForegroundColor Yellow
        Start-Process "https://vercel.com/diyorbek10/virtual-ofis/stores"
        exit 1
    }
}

Write-Host "`n(Bo'sh qoldirsangiz, eskisi o'zgarmaydi. Yozganingiz ekranda ko'rinmaydi.)" -ForegroundColor Yellow
$hasPw = $envList -match 'PANEL_PASSWORD'
Write-Host "1) Panelga kirish paroli. Yozayotganingizda harflar ko'rinmaydi - bu normal, yozib Enter bosing." -ForegroundColor Cyan
while ($true) {
    $pw = Read-Secret ($(if ($hasPw) { "   Yangi parol (o'zgartirmasangiz bo'sh qoldiring)" } else { "   Parol (kamida 6 belgi)" }))
    if ([string]::IsNullOrWhiteSpace($pw)) {
        if ($hasPw) { break }
        Write-Host "   Parol bo'sh. Qaytadan yozing." -ForegroundColor Yellow; continue
    }
    if ($pw.Trim().Length -lt 6) { Write-Host "   Kamida 6 belgi bo'lsin." -ForegroundColor Yellow; continue }
    $pw2 = Read-Secret "   Parolni yana bir marta yozing"
    if ($pw2 -ne $pw) { Write-Host "   Ikkalasi bir xil emas. Qaytadan." -ForegroundColor Yellow; continue }
    Set-Value 'PANEL_PASSWORD' $pw
    break
}

$owner = Read-Host "2) Xodimlar sizni nima deb chaqirsin (masalan: Diyorbek aka)"
if (-not [string]::IsNullOrWhiteSpace($owner)) { Set-Value 'OWNER_NAME' $owner }

$groq = Read-Secret "3) Groq API kaliti (bo'sh qoldirsangiz, Jarves'nikini olaman)"
if ([string]::IsNullOrWhiteSpace($groq) -and $envList -notmatch 'GROQ_API_KEY') {
    $jf = Pull-Prod '..\uz0-bot'
    $groq = From-EnvFile $jf 'GROQ_API_KEY'
    Remove-Item $jf -ErrorAction SilentlyContinue
    if ($groq) { Write-Host "Jarves'ning Groq kaliti olindi." -ForegroundColor Green }
}
if (-not [string]::IsNullOrWhiteSpace($groq)) { Set-Value 'GROQ_API_KEY' $groq }

$uz = Read-Secret "4) Uzum seller API tokeni (seller.uzum.uz -> Sozlamalar -> API; bo'sh = keyin)"
if (-not [string]::IsNullOrWhiteSpace($uz)) { Set-Value 'UZUM_API_TOKEN' $uz }

$tg = Read-Secret "5) Ertalabki hisobot uchun Telegram bot tokeni (bo'sh = keyin)"
if (-not [string]::IsNullOrWhiteSpace($tg) -and $tg.Trim() -notmatch '^\d{6,12}:[A-Za-z0-9_-]{30,}$') {
    Write-Host "   Bu Telegram bot tokeniga o'xshamaydi - hozircha o'tkazib yuboraman (keyin qayta sozlash mumkin)." -ForegroundColor Yellow
    $tg = ''
}
if (-not [string]::IsNullOrWhiteSpace($tg)) {
    Set-Value 'TG_BOT_TOKEN' $tg
    $chat = Read-Host "   Sizning Telegram ID raqamingiz"
    if ($chat.Trim() -match '^-?\d{5,15}$') { Set-Value 'TG_CHAT_ID' $chat } else { Write-Host "   ID faqat raqam bo'ladi - o'tkazib yuborildi." -ForegroundColor Yellow }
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
