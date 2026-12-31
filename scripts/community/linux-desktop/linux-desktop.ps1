<#
.SYNOPSIS
  A KDE Plasma desktop on Wayland in a container, to try and test the Linux app on a Windows PC. README.md beside this file.
.EXAMPLE
  ./linux-desktop.ps1 build
  ./linux-desktop.ps1 view -App 0.1.91
  ./linux-desktop.ps1 test lock-hold unlock -App C:\builds\my.AppImage -Set TRIES=5
#>
param(
  [Parameter(Mandatory, Position = 0)][ValidateSet('build', 'view', 'test')][string]$Do,
  # test: its name, then what it takes (each script's header says)
  [Parameter(Position = 1, ValueFromRemainingArguments)][string[]]$What = @(),
  # a released version (0.1.91), or the path of an AppImage; for `test resize` also an electron-v...-linux-x64.zip, for a bare window
  [string]$App = '',
  # settings for the test or for KWin, as NAME=value
  [string[]]$Set = @(),
  [int]$Cpus = 2,
  [int]$Port = 6080,
  # build: the Plasma version that must come out, or 'any'
  [string]$Plasma = '6.8.4',
  [switch]$NoCache
)
$ErrorActionPreference = 'Stop'
$image = 'eqc-linux-desktop:f44'
$work = Join-Path ([IO.Path]::GetTempPath()) 'eqc-linux-desktop'

docker version --format '{{.Server.Version}}' *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker does not answer. Start Docker Desktop first.' }

if ($Do -eq 'build') {
  # @(...) around it: PowerShell makes a list of one into a plain word, and splats that letter by letter.
  $more = @(if ($NoCache) { '--no-cache' })
  docker build @more --build-arg "PLASMA=$Plasma" -t $image $PSScriptRoot
  exit $LASTEXITCODE
}

function Get-Release([string]$Version) {
  $dir = Join-Path $work "app\$Version"
  $from = "https://github.com/kaltinril/everquest-companion/releases/download/community-$Version"
  New-Item -ItemType Directory -Force $dir | Out-Null
  $sums = Join-Path $dir 'SHA256SUMS-linux.txt'
  Invoke-WebRequest "$from/SHA256SUMS-linux.txt" -OutFile $sums
  # The file's name changed after 0.1.90, so it is read from the list.
  $line = Get-Content $sums | Where-Object { $_ -match '^([0-9a-f]{64})\s+\*?([\w.-]+\.AppImage)$' } | Select-Object -First 1
  if (-not $line) { throw "community-$Version has no AppImage in SHA256SUMS-linux.txt" }
  $want, $name = ($line -split '\s+\*?')[0, 1]
  $file = Join-Path $dir $name
  $good = { (Test-Path $file) -and (Get-FileHash $file -Algorithm SHA256).Hash -eq $want }
  if (-not (& $good)) {
    Write-Host "Downloading $name of $Version ..."
    Invoke-WebRequest "$from/$name" -OutFile $file
    if (-not (& $good)) { throw "$file is not the file the release lists: wrong SHA-256" }
  }
  $file
}

if ($App -eq '') { throw 'Say which app: -App 0.1.91, or -App <path of an AppImage>' }
$appImage = if ($App -match '^\d+\.\d+\.\d+$') { Get-Release $App } else { (Resolve-Path $App).Path }
$inside = if ($appImage -like '*.zip') { 'electron.zip' } else { 'app.AppImage' }
$out = Join-Path $work ("out\{0:yyyyMMdd-HHmmss}" -f (Get-Date))
New-Item -ItemType Directory -Force $out | Out-Null

# KWin draws and takes pictures through a render device. Docker Desktop has one; only that one file is handed in, with its group.
$ErrorActionPreference = 'Continue'
$group = docker run --rm --network none --device /dev/dri/renderD128 --entrypoint stat $image -c %g /dev/dri/renderD128 2>$null
$ErrorActionPreference = 'Stop'
$gpu = @(if ($LASTEXITCODE -eq 0) { '--device', '/dev/dri/renderD128', '--group-add', "$group" } else {
  Write-Warning 'No /dev/dri/renderD128 (or no image yet: run build). Pictures, and so view, do not work without it.'
})
$name = "eqc-linux-desktop-$PID"
$run = @('run', '--rm', '--init', '--name', $name, '--cpus', "$Cpus", '--memory', '6g', '--shm-size', '1g',
  '--tmpfs', '/run/user/1000:uid=1000,gid=1000,mode=0700,exec', '-v', "${out}:/out", '-v', "${appImage}:/app/${inside}:ro") + $gpu
foreach ($s in $Set) { $run += @('-e', $s) }
if ($Do -eq 'view') { $run += @('-p', "127.0.0.1:${Port}:6080", '-e', "VIEW_PORT=$Port"); $What = @('view') + $What }
# A test needs no network, so the app cannot ask anybody for anything.
else { $run += @('--network', 'none') }
if ($What.Count -eq 0) { throw 'Say which test: lock-own, lock-menu, lock-corner, lock-hold, resize, resize-after' }

Write-Host "App: $appImage"
Write-Host "Results: $out"
try { docker @run $image @What; $code = $LASTEXITCODE }
finally { docker rm -f $name *> $null }
exit $code
