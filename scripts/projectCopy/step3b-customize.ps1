#!/usr/bin/env pwsh
<#
.SYNOPSIS
    新規リポジトリ自動生成スクリプト - ステップ2: カスタマイズ
.DESCRIPTION
    firebase.json, firebase-config.json, .firebaserc などをプロジェクト固有に修正
    使用方法: .\step3b-customize.ps1 -ProjectId "motive-iji3" -RepoPath "C:\path\to\new-repo" -FirebaseConfig "config.json"
.PARAMETER ProjectId
    新規プロジェクトID (例: motive-iji3)
.PARAMETER RepoPath
    リポジトリディレクトリ（絶対パス）
.PARAMETER FirebaseConfig
    Firebase Web設定JSON ファイルパス
#>

param(
    [Parameter(Mandatory=$true)]
    [string]$ProjectId,
    
    [Parameter(Mandatory=$true)]
    [string]$RepoPath,
    
    [Parameter(Mandatory=$false)]
    [string]$FirebaseConfig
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
Write-Log "ステップ3b: カスタマイズ" Info
Write-Log "========================================" Info
Write-Log ""
Write-Log "プロジェクトID: $ProjectId" Info
Write-Log "リポジトリパス: $RepoPath" Info
Write-Log ""

# パス検証
if (-not (Test-Path $RepoPath)) {
    Write-Log "エラー: リポジトリが見つかりません: $RepoPath" Error
    exit 1
}

# firebase.json をカスタマイズ
Write-Log "firebase.json をカスタマイズ中..." Info
$firebaseJsonPath = "$RepoPath\firebase.json"

if (Test-Path $firebaseJsonPath) {
    $content = Get-Content $firebaseJsonPath -Raw
    # motive-iji-sandobox を新規プロジェクトIDに置換
    $content = $content -replace 'motive-iji-sandobox', $ProjectId
    
    Set-Content -Path $firebaseJsonPath -Value $content -Encoding UTF8
    Write-Log "✓ firebase.json をカスタマイズ" Success
} else {
    Write-Log "⚠ firebase.json が見つかりません" Warning
}

# .firebaserc をカスタマイズ
Write-Log ".firebaserc をカスタマイズ中..." Info
$firebaseRcPath = "$RepoPath\.firebaserc"

if (Test-Path $firebaseRcPath) {
    $firebaseRcContent = @{
        projects = @{
            default = $ProjectId
        }
    } | ConvertTo-Json

    Set-Content -Path $firebaseRcPath -Value $firebaseRcContent -Encoding UTF8
    Write-Log "✓ .firebaserc をカスタマイズ" Success
} else {
    Write-Log "⚠ .firebaserc が見つかりません" Warning
}

# firebase-config.json のカスタマイズ
Write-Log "" Info
Write-Log "firebase-config.json のカスタマイズ中..." Info

$firebaseConfigPath = "$RepoPath\public\common\firebase-config.json"

if ($FirebaseConfig -and (Test-Path $FirebaseConfig)) {
    Write-Log "Firebase設定ファイル: $FirebaseConfig" Info
    Copy-Item -Path $FirebaseConfig -Destination $firebaseConfigPath -Force
    Write-Log "✓ Firebase設定ファイルをコピー" Success
} else {
    # Firebase設定が提供されない場合、テンプレートを作成
    Write-Log "Firebase Web設定が提供されていません" Warning
    Write-Log "手動でFirebase Consoleから以下を取得してください:" Warning
    Write-Log "" Warning
    
    $templateConfig = @{
        apiKey = "{動画Firebase ConsoleのAPIキー}"
        authDomain = "$ProjectId.firebaseapp.com"
        projectId = $ProjectId
        storageBucket = "$ProjectId.firebasestorage.app"
        messagingSenderId = "{Firebase Consoleのメッセージング送信者ID}"
        appId = "{Firebase ConsoleのアプリケーションID}"
        measurementId = "{Google AnalyticsID（オプション）}"
    } | ConvertTo-Json

    Set-Content -Path $firebaseConfigPath -Value $templateConfig -Encoding UTF8
    Write-Log "✓ テンプレートを作成（要手動編集）: $firebaseConfigPath" Warning
}

# package.json のプロジェクト名をカスタマイズ（オプション）
Write-Log "" Info
Write-Log "package.json をカスタマイズ中..." Info

$packageJsonPath = "$RepoPath\package.json"
if (Test-Path $packageJsonPath) {
    $packageJson = Get-Content $packageJsonPath | ConvertFrom-Json
    $packageJson.name = $ProjectId
    $packageJson | ConvertTo-Json | Set-Content -Path $packageJsonPath -Encoding UTF8
    Write-Log "✓ package.json 名をカスタマイズ（name: $ProjectId）" Success
}

# サマリー
Write-Log "" Info
Write-Log "========================================" Info
Write-Log "カスタマイズ完了！" Success
Write-Log "========================================" Info
Write-Log "" Info
Write-Log "⚠ 確認が必要な項目:" Warning
Write-Log "  1. $firebaseConfigPath" Warning
Write-Log "     - apiKey" Warning
Write-Log "     - messagingSenderId" Warning
Write-Log "     - appId" Warning
Write-Log "     - measurementId（必要な場合）" Warning
Write-Log "" Info
Write-Log "次のステップ（ステップ3c）:" Info
Write-Log "  1. Firebase Console で認証情報を確認" Info
Write-Log "  2. $firebaseConfigPath を編集（必要な場合）" Info
Write-Log "  3. .\step3c-deploy.ps1 を実行してデプロイ" Info
Write-Log "" Info
