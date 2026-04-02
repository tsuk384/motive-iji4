#!/usr/bin/env pwsh
# Public フォルダの全ファイル比較スクリプト

$baseDir = "C:\Users\2carmode\Documents\Develoment"
$sb = "$baseDir\jibunfta_moti_sb\public"
$moti2 = "$baseDir\jibunfta_moti2\public"
$moti = "$baseDir\JibunFTA(moti)\public"

Write-Host "=== public folder file comparison ===" -ForegroundColor Cyan
Write-Host ""

# Get sb file list
$sbFiles = Get-ChildItem -Path $sb -Recurse -File | ForEach-Object {
    $_.FullName -replace [regex]::Escape("$sb\"), ""
} | Sort-Object

Write-Host "File count:"
Write-Host "  jibunfta_moti_sb: $(($sbFiles | Measure-Object).Count)"
Write-Host "  jibunfta_moti2: $((Get-ChildItem -Path $moti2 -Recurse -File | Measure-Object).Count)"
Write-Host "  JibunFTA(moti): $((Get-ChildItem -Path $moti -Recurse -File | Measure-Object).Count)"
Write-Host ""
Write-Host "Detecting differences..." -ForegroundColor Yellow
Write-Host ""

$differences = @()
$processedCount = 0

foreach ($file in $sbFiles) {
    $processedCount++
    
    $sbPath = Join-Path $sb $file
    $moti2Path = Join-Path $moti2 $file
    $motiPath = Join-Path $moti $file
    
    try {
        $sbHash = (Get-FileHash $sbPath -Algorithm SHA256 -ErrorAction Stop).Hash
        
        # moti2との比較
        if (Test-Path $moti2Path) {
            $moti2Hash = (Get-FileHash $moti2Path -Algorithm SHA256 -ErrorAction Stop).Hash
            if ($sbHash -ne $moti2Hash) {
                $differences += [PSCustomObject]@{
                    File = $file
                    Status = "sb ≠ moti2"
                    sbHash = $sbHash
                    moti2Hash = $moti2Hash
                    motiHash = ""
                }
            }
        } else {
            $differences += [PSCustomObject]@{
                File = $file
                Status = "MISSING in moti2"
                sbHash = $sbHash
                moti2Hash = "N/A"
                motiHash = ""
            }
        }
        
        # motiとの比較
        if (Test-Path $motiPath) {
            $motiHash = (Get-FileHash $motiPath -Algorithm SHA256 -ErrorAction Stop).Hash
            if ($sbHash -ne $motiHash) {
                if (($differences | Where-Object { $_.File -eq $file }).Count -eq 0) {
                    $differences += [PSCustomObject]@{
                        File = $file
                        Status = "sb ≠ moti"
                        sbHash = $sbHash
                        moti2Hash = ""
                        motiHash = $motiHash
                    }
                }
            }
        } else {
            if (($differences | Where-Object { $_.File -eq $file }).Count -eq 0) {
                $differences += [PSCustomObject]@{
                    File = $file
                    Status = "MISSING in moti"
                    sbHash = $sbHash
                    moti2Hash = ""
                    motiHash = "N/A"
                }
            }
        }
    } catch {
        Write-Host "Error: $file - $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host ""
if ($differences.Count -eq 0) {
    Write-Host "OK: All files in sb/public are identical to other repos" -ForegroundColor Green
} else {
    Write-Host "WARNING: Found $($differences.Count) different files" -ForegroundColor Yellow
    Write-Host ""
    $differences | Format-Table -Property File, Status -AutoSize | Out-String | Write-Host
}
