# ============================================================================
# StayDesk - One-Step MariaDB & Environment Setup Script (Windows 11)
# Prompts for your MariaDB root password privately (never stored or logged).
# Safe: Never drops or overwrites existing databases.
# ============================================================================

$ErrorActionPreference = "Stop"

$mariaBin = "C:\Program Files\MariaDB 13.1\bin\mariadb.exe"
if (-not (Test-Path $mariaBin)) {
    $cmd = Get-Command mariadb.exe -ErrorAction SilentlyContinue
    if ($cmd) {
        $mariaBin = $cmd.Source
    } else {
        Write-Host "Could not find mariadb.exe. Update `$mariaBin in this script to your MariaDB bin path." -ForegroundColor Red
        exit 1
    }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

Write-Host ""
Write-Host "StayDesk Database Setup" -ForegroundColor White
Write-Host "-----------------------" -ForegroundColor DarkGray

# Generate secure random passwords for staydesk_app and JWT_SECRET
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
function New-RandomHex([int]$bytes) {
    $buf = New-Object byte[] $bytes
    $rng.GetBytes($buf)
    return ($buf | ForEach-Object { $_.ToString("x2") }) -join ""
}

$appPassword = "Sd_" + (New-RandomHex 12)
$jwtSecret   = New-RandomHex 32

# Read MariaDB root password securely (no echo)
$secureRootPwd = Read-Host -Prompt "Enter your MariaDB root password" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureRootPwd)
try {
    $rootPwd = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

# Build temporary init SQL (executed as root, deleted immediately after)
$initSql = @"
CREATE DATABASE IF NOT EXISTS staydesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS staydesk_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'staydesk_app'@'localhost' IDENTIFIED BY '$appPassword';
ALTER USER 'staydesk_app'@'localhost' IDENTIFIED BY '$appPassword';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, EXECUTE, TRIGGER, CREATE VIEW, SHOW VIEW
  ON staydesk.* TO 'staydesk_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, EXECUTE, TRIGGER, CREATE VIEW, SHOW VIEW
  ON staydesk_test.* TO 'staydesk_app'@'localhost';
FLUSH PRIVILEGES;
"@

Write-Host "Creating staydesk & staydesk_test databases and staydesk_app user..." -ForegroundColor Cyan
$env:MYSQL_PWD = $rootPwd
try {
    $initSql | & $mariaBin -u root --default-character-set=utf8mb4
    if ($LASTEXITCODE -ne 0) { throw "Failed to authenticate as root or create databases." }
} finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}

# Write .env (keeps existing .env backed up only if present)
$envPath = Join-Path $repoRoot ".env"
if (Test-Path $envPath) {
    $backup = "$envPath.backup"
    Copy-Item $envPath $backup -Force
    Write-Host "Existing .env backed up to .env.backup" -ForegroundColor Yellow
}

$envContent = @"
DB_HOST=localhost
DB_PORT=3306
DB_USER=staydesk_app
DB_PASSWORD=$appPassword
DB_NAME=staydesk
TEST_DB_NAME=staydesk_test
PORT=5000
NODE_ENV=development
FRONTEND_ORIGIN=http://localhost:5173
JWT_SECRET=$jwtSecret
JWT_EXPIRES_IN=12h
REQUIRE_FULL_PAYMENT_AT_CHECKOUT=false
"@
Set-Content -Path $envPath -Value $envContent -Encoding UTF8
Write-Host "Wrote .env with generated staydesk_app password and JWT_SECRET." -ForegroundColor Green

# Import schema, views, triggers, procedures into staydesk as staydesk_app
$env:MYSQL_PWD = $appPassword
try {
    $files = @(
        "database/schema.sql",
        "database/views.sql",
        "database/triggers.sql",
        "database/procedures.sql"
    )
    foreach ($file in $files) {
        Write-Host "Importing $file..." -ForegroundColor Cyan
        Get-Content -Raw (Join-Path $repoRoot $file) | & $mariaBin -u staydesk_app --default-character-set=utf8mb4 staydesk
        if ($LASTEXITCODE -ne 0) { throw "Failed importing $file" }
    }

    # Check if users table is empty before seeding so existing data is never duplicated
    $userCount = (& $mariaBin -u staydesk_app -N -e "SELECT COUNT(*) FROM users;" staydesk).Trim()
    if ($userCount -eq "0") {
        Write-Host "Importing database/seed.sql..." -ForegroundColor Cyan
        Get-Content -Raw (Join-Path $repoRoot "database/seed.sql") | & $mariaBin -u staydesk_app --default-character-set=utf8mb4 staydesk
        if ($LASTEXITCODE -ne 0) { throw "Failed importing database/seed.sql" }
    } else {
        Write-Host "Database already contains $userCount user(s); skipping seed.sql." -ForegroundColor Yellow
    }
} finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "StayDesk database setup complete!" -ForegroundColor Green
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  1. Run automated tests:  npm test"
Write-Host "  2. Start the app:        npm run dev"
