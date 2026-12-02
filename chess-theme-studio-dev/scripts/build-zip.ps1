# Crée chess-theme-studio-vX_Y_Z.zip sur le Bureau (version lue dans manifest.json), avec un dossier racine fixe « chess-theme-studio »,
# puis vérifie que chaque fichier du zip est identique à la source. Ne remplace jamais un zip existant.
param([string]$Out = (Join-Path ([Environment]::GetFolderPath('Desktop')) ''))
$ErrorActionPreference = 'Stop'
$src = (Resolve-Path (Join-Path $PSScriptRoot '..\..\chess-theme-studio')).Path
$version = (Get-Content (Join-Path $src 'manifest.json') -Raw | ConvertFrom-Json).version
$zipPath = Join-Path $Out ('chess-theme-studio-v' + $version.Replace('.', '_') + '.zip')
if (Test-Path $zipPath) { throw "existe deja : $zipPath (change la version dans manifest.json)" }
# tout sauf les fichiers cachés (.gitattributes…)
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
    if ($h1 -ne $h2) { $bad++; "DIFFERENT : $p" }
  }
  "$zipPath : $n fichiers ($($files.Count) attendus), differences : $bad, $([math]::Round((Get-Item $zipPath).Length / 1MB, 2)) Mo"
} finally { $z.Dispose() }
# compter avant Dispose : une archive fermée ne donne plus ses entrées
if ($bad -or $n -ne $files.Count) { throw 'zip invalide' }
