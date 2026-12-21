# Run from a PowerShell prompt with .\releases\verify-download.ps1
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$manifest = Join-Path $PSScriptRoot 'SHA256SUMS.txt'
$lines = @(Get-Content -LiteralPath $manifest -Encoding UTF8 | Where-Object { $_.Trim() })
if ($lines.Count -ne 6) { throw 'Expected six archives in SHA256SUMS.txt.' }
$bad = 0
foreach ($line in $lines) {
    if ($line -notmatch '^([a-fA-F0-9]{64})\s+([a-zA-Z0-9_.-]+\.zip)$') { throw 'Invalid SHA256SUMS entry.' }
    $expected = $Matches[1]
    $name = $Matches[2]
    $path = Join-Path $PSScriptRoot $name
    $archive = $null
    try {
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Missing file.' }
        if ((Get-Item -LiteralPath $path).Length -lt 1024) {
            $header = Get-Content -LiteralPath $path -Encoding ASCII -TotalCount 1
            if ($header -like 'version https://git-lfs.github.com/*') {
                throw 'Git LFS pointer. Run git lfs pull in a Git clone or download the actual ZIP from GitHub.'
            }
            throw 'Incomplete ZIP.'
        }
        if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $expected) { throw 'SHA-256 mismatch.' }
        $archive = [System.IO.Compression.ZipFile]::OpenRead($path)
        if (-not ($archive.Entries | Where-Object { $_.Name -like '*.exe' })) { throw 'No program in the archive.' }
        Write-Output ("OK    {0}  ({1} entries)" -f $name,$archive.Entries.Count)
    } catch {
        $bad++
        Write-Warning ("{0}  {1}" -f $name,$_.Exception.Message)
    } finally {
        if ($null -ne $archive) { $archive.Dispose() }
    }
}
if ($bad -gt 0) { throw ("{0} of 6 archives need attention." -f $bad) }
Write-Output 'All six ZIPs match their SHA-256 values and contain executables.'
