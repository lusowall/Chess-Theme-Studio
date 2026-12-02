# Creates chess-theme-studio-vX_Y_Z.zip on the Desktop (version read from manifest.json), with a fixed root folder "chess-theme-studio",
# then checks that every file in the zip is identical to the source. Never replaces an existing zip.
param([string]$Out = (Join-Path ([Environment]::GetFolderPath('Desktop')) ''))
$ErrorActionPreference = 'Stop'
$src = (Resolve-Path (Join-Path $PSScriptRoot '..\..\chess-theme-studio')).Path
$version = (Get-Content (Join-Path $src 'manifest.json') -Raw | ConvertFrom-Json).version
$zipPath = Join-Path $Out ('chess-theme-studio-v' + $version.Replace('.', '_') + '.zip')
if (Test-Path $zipPath) { throw "already exists: $zipPath (change the version in manifest.json)" }
# everything except hidden files (.gitattributes…)
$files = Get-ChildItem $src -Recurse -File | Where-Object { $_.FullName.Substring($src.Length + 1) -notmatch '(^|\\)\.' }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($f in $files) {
    $rel = 'chess-theme-studio/' + $f.FullName.Substring($src.Length + 1).Replace('\', '/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, 'Optimal')
  }
} finally { $zip.Dispose() }
$sha = [Security.Cryptography.SHA256]::Create()
$z = [IO.Compression.ZipFile]::OpenRead($zipPath); $bad = 0
try {
  $n = $z.Entries.Count
  foreach ($e in $z.Entries) {
    $st = $e.Open(); try { $h1 = [BitConverter]::ToString($sha.ComputeHash($st)) } finally { $st.Dispose() }
    $p = Join-Path $src ($e.FullName.Substring('chess-theme-studio/'.Length).Replace('/', '\'))
    $fs = [IO.File]::OpenRead($p); try { $h2 = [BitConverter]::ToString($sha.ComputeHash($fs)) } finally { $fs.Dispose() }
    if ($h1 -ne $h2) { $bad++; "DIFFERENT: $p" }
  }
  "$zipPath : $n files ($($files.Count) expected), differences: $bad, $([math]::Round((Get-Item $zipPath).Length / 1MB, 2)) MB"
} finally { $z.Dispose() }
# count before Dispose: a closed archive no longer gives its entries
if ($bad -or $n -ne $files.Count) { throw 'invalid zip' }
