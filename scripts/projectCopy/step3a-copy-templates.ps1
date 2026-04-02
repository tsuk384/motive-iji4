#!/usr/bin/env pwsh
<#
.SYNOPSIS
    新規リポジトリ自動生成スクリプト - ステップ1: テンプレート複製
.DESCRIPTION
    jibunfta_moti_sb から新規プロジェクト向けにテンプレートファイルを複製
    使用方法: .\step3a-copy-templates.ps1 -ProjectId "motive-iji3" -OutputPath "C:\path\to\new-repo"
.PARAMETER ProjectId
    新規プロジェクトID (例: motive-iji3, motive-iji4)
.PARAMETER OutputPath
    複製先ディレクトリ（絶対パス）
#>

param(
    [Parameter(Mandatory=$true)]
    [string]$ProjectId,
    
    [Parameter(Mandatory=$true)]
    [string]$OutputPath
)

# 色定義
$colors = @{
    Success = 'Green'
    Warning = 'Yellow'
    Error = 'Red'
    Info = 'Cyan'
}

# ログ関数
function Write-Log {
    param([string]$Message, [string]$Type = 'Info')
    $color = $colors[$Type]
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] " -NoNewline
    Write-Host $Message -ForegroundColor $color
}

Write-Log "========================================" Info
Write-Log "ステップ3a: テンプレート複製" Info
Write-Log "========================================" Info
Write-Log ""
Write-Log "プロジェクトID: $ProjectId" Info
Write-Log "出力先: $OutputPath" Info
Write-Log ""

# パス検証
$sourceRepo = "C:\Users\2carmode\Documents\Develoment\jibunfta_moti_sb"

if (-not (Test-Path $sourceRepo)) {
    Write-Log "エラー: ソースリポジトリが見つかりません: $sourceRepo" Error
    exit 1
}

if (Test-Path $OutputPath) {
    Write-Log "警告: 出力先が既に存在します: $OutputPath" Warning
    $response = Read-Host "上書きしますか? (y/n)"
    if ($response -ne 'y') {
        Write-Log "キャンセルしました" Warning
        exit 0
    }
    Remove-Item -Path $OutputPath -Recurse -Force
}

# 出力ディレクトリ作成
New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null
Write-Log "✓ 出力ディレクトリを作成しました" Success

# テンプレート化対象をコピー
Write-Log "" Info
Write-Log "テンプレート化対象をコピー中..." Info

$filesToCopy = @(
    @{ Source = "$sourceRepo\public"; Dest = "$OutputPath\public" },
    @{ Source = "$sourceRepo\docs"; Dest = "$OutputPath\docs" },
    @{ Source = "$sourceRepo\tests"; Dest = "$OutputPath\tests" },
    @{ Source = "$sourceRepo\scripts"; Dest = "$OutputPath\scripts" },
    @{ Source = "$sourceRepo\.gitignore"; Dest = "$OutputPath\.gitignore" }
)

$filesToCopy | ForEach-Object {
    $source = $_.Source
    $dest = $_.Dest
    
    if (Test-Path $source) {
        if ((Get-Item $source).PSIsContainer) {
            Copy-Item -Path $source -Destination $dest -Recurse -Force
            Write-Log "✓ $([System.IO.Path]::GetFileName($source))/ をコピー" Success
        } else {
            Copy-Item -Path $source -Destination $dest -Force
            Write-Log "✓ $([System.IO.Path]::GetFileName($source)) をコピー" Success
        }
    } else {
        Write-Log "⚠ $source が見つかりません（スキップ）" Warning
    }
}

# functions フォルダ作成
Write-Log "✓ functions/ フォルダを作成" Success
New-Item -ItemType Directory -Path "$OutputPath\functions" -Force | Out-Null

# functions の重要ファイルをコピー
@(
    "package.json",
    "package-lock.json",
    "index.js"
) | ForEach-Object {
    $source = "$sourceRepo\functions\$_"
    $dest = "$OutputPath\functions\$_"
    
    if (Test-Path $source) {
        Copy-Item -Path $source -Destination $dest -Force
        Write-Log "  ✓ functions/$_ をコピー" Success
    }
}

# ルートレベルのファイルをコピー
Write-Log "" Info
Write-Log "ルートレベルのファイルをコピー中..." Info

@(
    "package.json",
    "package-lock.json",
    "firebase.json",
    "firestore.rules",
    "firestore.indexes.json",
    "README.md"
) | ForEach-Object {
    $source = "$sourceRepo\$_"
    $dest = "$OutputPath\$_"
    
    if (Test-Path $source) {
        Copy-Item -Path $source -Destination $dest -Force
        Write-Log "✓ $_ をコピー" Success
    } else {
        Write-Log "⚠ $_ が見つかりません（スキップ）" Warning
    }
}

# public/common/firebase-config.json をコピー（後でカスタマイズ予定）
$firebaseConfigSrc = "$sourceRepo\public\common\firebase-config.json"
$firebaseConfigDest = "$OutputPath\public\common\firebase-config.json"

if (Test-Path $firebaseConfigSrc) {
    Copy-Item -Path $firebaseConfigSrc -Destination $firebaseConfigDest -Force
    Write-Log "✓ firebase-config.json をコピー（後でカスタマイズ予定）" Warning
}

# .firebaserc テンプレートを作成
Write-Log "" Info
Write-Log ".firebaserc テンプレートを作成中..." Info

$firebaseRcContent = @{
    projects = @{
        default = "{PROJECT_ID}"
    }
} | ConvertTo-Json

$firebaseRcContent | Out-File -FilePath "$OutputPath\.firebaserc" -Encoding UTF8 -Force
Write-Log "✓ .firebaserc テンプレートを作成（後でカスタマイズ予定）" Warning

# サマリー
Write-Log "" Info
Write-Log "========================================" Info
Write-Log "テンプレート複製完了！" Success
Write-Log "========================================" Info
Write-Log "" Info
Write-Log "次のステップ（ステップ3b）:" Info
Write-Log "  1. Firebase Console で新規プロジェクトを作成" Info
Write-Log "  2. Firebase Web設定を取得" Info
Write-Log "  3. .\step3b-customize.ps1 を実行してカスタマイズ" Info
Write-Log "" Info
Write-Log "出力先: $OutputPath" Info
