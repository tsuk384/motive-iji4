#!/usr/bin/env pwsh
<#
.SYNOPSIS
    新規リポジトリ自動生成マスタースクリプト
.DESCRIPTION
    motive-iji3, motive-iji4 などの新規プロジェクトを一括生成
    全ステップをアシストします
.EXAMPLE
    .\step3-master.ps1
#>

# 色定義
$colors = @{
    Success = 'Green'
    Warning = 'Yellow'
    Error = 'Red'
    Info = 'Cyan'
    Highlight = 'Magenta'
}

# ログ関数
function Write-Log {
    param([string]$Message, [string]$Type = 'Info')
    $color = $colors[$Type]
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] " -NoNewline
    Write-Host $Message -ForegroundColor $color
}

function Write-Title {
    param([string]$Title)
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host $Title -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
}

# メニュー関数
function Show-Menu {
    Write-Title "新規リポジトリ自動生成 - マスタースクリプト"
    Write-Log "以下のいずれかを選択してください:" Info
    Write-Host ""
    Write-Host "  1. motive-iji3 を生成" -ForegroundColor Yellow
    Write-Host "  2. motive-iji4 を生成" -ForegroundColor Yellow
    Write-Host "  3. カスタムプロジェクトを生成" -ForegroundColor Yellow
    Write-Host "  4. 両方を生成 (motive-iji3, motive-iji4)" -ForegroundColor Yellow
    Write-Host "  5. 終了" -ForegroundColor Yellow
    Write-Host ""
}

function Generate-Project {
    param(
        [string]$ProjectId,
        [string]$OutputDir
    )
    
    Write-Title "プロジェクト生成開始: $ProjectId"
    
    # ステップ3a: テンプレート複製
    Write-Log "ステップ3a: テンプレート複製を実行中..." Info
    Write-Log "コマンド: .\step3a-copy-templates.ps1 -ProjectId `"$ProjectId`" -OutputPath `"$OutputDir`"" Highlight
    Write-Host ""
    
    & ".\step3a-copy-templates.ps1" -ProjectId $ProjectId -OutputPath $OutputDir
    
    if ($LASTEXITCODE -ne 0) {
        Write-Log "エラー: ステップ3a が失敗しました" Error
        return $false
    }
    
    # ステップ3b: カスタマイズ
    Write-Log "" Info
    Write-Log "ステップ3b: カスタマイズを実行中..." Info
    Write-Log "コマンド: .\step3b-customize.ps1 -ProjectId `"$ProjectId`" -RepoPath `"$OutputDir`"" Highlight
    Write-Host ""
    
    & ".\step3b-customize.ps1" -ProjectId $ProjectId -RepoPath $OutputDir
    
    if ($LASTEXITCODE -ne 0) {
        Write-Log "エラー: ステップ3b が失敗しました" Error
        return $false
    }
    
    # Firebase 設定確認
    Write-Log "" Info
    Write-Log "Firebase設定の確認が必要です" Warning
    Write-Log "必ず以下のファイルを確認・編集してください:" Warning
    Write-Log "  $OutputDir\public\common\firebase-config.json" Warning
    Write-Log "" Info
    
    $editNow = Read-Host "firebase-config.json を編集しますか? (y/n)"
    if ($editNow -eq 'y') {
        notepad "$OutputDir\public\common\firebase-config.json"
    }
    
    # ステップ3c: Git初期化
    Write-Log "" Info
    Write-Log "ステップ3c: Git初期化・デプロイを実行中..." Info
    
    $gitUrl = Read-Host "Git リモートURL を入力してください (省略可能)"
    
    Write-Log "コマンド: .\step3c-deploy.ps1 -RepoPath `"$OutputDir`"" Highlight
    Write-Host ""
    
    if ($gitUrl) {
        & ".\step3c-deploy.ps1" -RepoPath $OutputDir -GitUrl $gitUrl -GitBranch "main"
    } else {
        & ".\step3c-deploy.ps1" -RepoPath $OutputDir -GitBranch "main"
    }
    
    Write-Log "" Info
    Write-Log "プロジェクト生成完了！" Success
    Write-Log "出力先: $OutputDir" Info
    
    return $true
}

# メイシンロープ
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$parentDir = Split-Path -Parent $scriptDir
$developmentDir = "C:\Users\2carmode\Documents\Develoment"

while ($true) {
    Show-Menu
    
    $choice = Read-Host "選択"
    
    switch ($choice) {
        '1' {
            $projectId = "motive-iji3"
            $outputDir = "$developmentDir\motive-iji3"
            Generate-Project -ProjectId $projectId -OutputDir $outputDir
        }
        '2' {
            $projectId = "motive-iji4"
            $outputDir = "$developmentDir\motive-iji4"
            Generate-Project -ProjectId $projectId -OutputDir $outputDir
        }
        '3' {
            Write-Log "" Info
            $projectId = Read-Host "プロジェクトID を入力してください"
            $outputDir = Read-Host "出力先ディレクトリを入力してください"
            Generate-Project -ProjectId $projectId -OutputDir $outputDir
        }
        '4' {
            Write-Log "motive-iji3 を生成中..." Info
            $projectId1 = "motive-iji3"
            $outputDir1 = "$developmentDir\motive-iji3"
            Generate-Project -ProjectId $projectId1 -OutputDir $outputDir1
            
            Write-Log "" Info
            Write-Log "motive-iji4 を生成中..." Info
            $projectId2 = "motive-iji4"
            $outputDir2 = "$developmentDir\motive-iji4"
            Generate-Project -ProjectId $projectId2 -OutputDir $outputDir2
            
            Write-Log "" Info
            Write-Log "両プロジェクト生成完了！" Success
        }
        '5' {
            Write-Log "終了します" Info
            exit 0
        }
        default {
            Write-Log "無効な選択です" Error
        }
    }
    
    Write-Log "" Info
    Write-Log "別のプロジェクトを生成しますか? (y/n)" Info
    $continueChoice = Read-Host
    if ($continueChoice -ne 'y') {
        Write-Log "終了します" Info
        exit 0
    }
    
    Clear-Host
}
