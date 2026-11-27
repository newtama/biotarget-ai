# Portable local PostgreSQL used during development on Windows.
# The binaries live in .dev/pgsql (gitignored) and the cluster in .dev/pgdata.
# For a normal checkout, use Docker Compose or a hosted Postgres instead.

param(
  [Parameter(Position = 0)]
  [ValidateSet("start", "stop", "status")]
  [string]$Action = "status"
)

$root = Join-Path $PSScriptRoot "..\.dev"
$bin = Join-Path $root "pgsql\bin"
$data = Join-Path $root "pgdata"
$log = Join-Path $root "pg.log"

if (-not (Test-Path (Join-Path $bin "pg_ctl.exe"))) {
  Write-Host "Portable PostgreSQL not found at $bin" -ForegroundColor Yellow
  Write-Host "Use 'docker compose up -d' instead, or install PostgreSQL and set POSTGRES_URL." -ForegroundColor Yellow
  exit 1
}

switch ($Action) {
  "start" {
    & (Join-Path $bin "pg_ctl.exe") -D $data -l $log -o "-p 5432" -w start
  }
  "stop" {
    & (Join-Path $bin "pg_ctl.exe") -D $data -w stop
  }
  "status" {
    & (Join-Path $bin "pg_ctl.exe") -D $data status
  }
}
