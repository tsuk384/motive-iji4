#!/usr/bin/env node

const fs = require('fs-extra');
const path = require('path');
const { execSync } = require('child_process');
const inquirer = require('inquirer');
const chalk = require('chalk');

const githubUtils = require('./github-utils');
const firebaseUtils = require('./firebase-utils');

const SOURCE_REPO = 'jibunfta_moti_sb';
// ローカルパスを使用（スクリプト実行ディレクトリから ../../ で親ディレクトリに移動）
const SOURCE_REPO_PATH = path.resolve(
  __dirname,
  '..',
  '..'
);
const GITHUB_OWNER = 'tsuk384';

/**
 * ステップ実行信息を表示
 */
function logStep(stepNumber, stepName) {
  console.log(chalk.cyan(`\n${'='.repeat(60)}`));
  console.log(chalk.cyan(`ステップ ${stepNumber}: ${stepName}`));
  console.log(chalk.cyan(`${'='.repeat(60)}\n`));
}

/**
 * 成功メッセージを表示
 */
function logSuccess(message) {
  console.log(chalk.green(`✓ ${message}`));
}

/**
 * エラーメッセージを表示
 */
function logError(message) {
  console.error(chalk.red(`✗ ${message}`));
}

/**
 * 情報メッセージを表示
 */
function logInfo(message) {
  console.log(chalk.blue(`ℹ ${message}`));
}

/**
 * ローカルリポジトリをコピー
 */
async function copyRepository(sourcePath, outputPath) {
  try {
    logInfo(`リポジトリをコピー中: ${sourcePath}`);
    await fs.copy(sourcePath, outputPath, {
      filter: (src) => {
        // .git, node_modules, .firebase は除外
        const relativePath = path.relative(sourcePath, src);
        return !relativePath.startsWith('.git') &&
               !relativePath.startsWith('node_modules') &&
               !relativePath.startsWith('.firebase');
      },
    });
    logSuccess(`リポジトリをコピーしました: ${outputPath}`);
  } catch (error) {
    logError(`リポジトリコピー失敗: ${error.message}`);
    throw error;
  }
}

/**
 * Git リモートを変更
 */
async function updateGitRemote(repoPath, newUrl) {
  try {
    // origin が存在する場合は削除（存在しない場合はエラーを無視）
    try {
      execSync(`cd "${repoPath}" && git remote remove origin`, {
        stdio: 'ignore',
      });
    } catch {
      // origin が存在しない場合は何もしない
    }
    
    execSync(`cd "${repoPath}" && git remote add origin ${newUrl}`, {
      stdio: 'inherit',
    });
    logSuccess(`Git リモート URL を設定しました`);
  } catch (error) {
    logError(`Git リモート設定失敗: ${error.message}`);
    throw error;
  }
}

/**
 * Git コミット＆プッシュ
 */
async function commitAndPush(repoPath, projectId, branch = 'main') {
  try {
    execSync(`cd "${repoPath}" && git add .`, { stdio: 'inherit' });
    execSync(
      `cd "${repoPath}" && git commit -m "Initial commit for ${projectId}"`,
      { stdio: 'inherit' }
    );
    execSync(`cd "${repoPath}" && git branch -M ${branch}`, {
      stdio: 'inherit',
    });
    execSync(`cd "${repoPath}" && git push -u origin ${branch}`, {
      stdio: 'inherit',
    });
    logSuccess(`コミット＆プッシュ完了`);
  } catch (error) {
    logError(`Git操作失敗: ${error.message}`);
    throw error;
  }
}

/**
 * Firebase設定を入力
 */
async function inputFirebaseConfig(projectId) {
  console.log(chalk.yellow(`\n${projectId} の Firebase SDK 設定を入力してください`));
  logInfo(
    `Firebase Console > プロジェクト設定 > Web アプリの設定 から以下の情報をコピーしてください`
  );

  const questions = [
    {
      type: 'input',
      name: 'apiKey',
      message: 'apiKey:',
      validate: (input) => input.length > 0 || '空白にはできません',
    },
    {
      type: 'input',
      name: 'authDomain',
      message: 'authDomain:',
      validate: (input) => input.length > 0 || '空白にはできません',
    },
    {
      type: 'input',
      name: 'projectId',
      message: 'projectId:',
      default: projectId,
      validate: (input) => input.length > 0 || '空白にはできません',
    },
    {
      type: 'input',
      name: 'storageBucket',
      message: 'storageBucket:',
      validate: (input) => input.length > 0 || '空白にはできません',
    },
    {
      type: 'input',
      name: 'messagingSenderId',
      message: 'messagingSenderId:',
      validate: (input) => input.length > 0 || '空白にはできません',
    },
    {
      type: 'input',
      name: 'appId',
      message: 'appId:',
      validate: (input) => input.length > 0 || '空白にはできません',
    },
    {
      type: 'input',
      name: 'measurementId',
      message: 'measurementId (オプション):',
    },
  ];

  const config = await inquirer.prompt(questions);
  return config;
}

/**
 * メイン処理
 */
async function main() {
  try {
    console.log(chalk.bold.cyan(`\n${'='.repeat(60)}`));
    console.log(chalk.bold.cyan(`  motive-iji リポジトリ複製＆デプロイスクリプト`));
    console.log(chalk.bold.cyan(`${'='.repeat(60)}\n`));

    // ステップ 0: 入力情報の確認
    logStep(0, 'セットアップ確認');

    const { githubToken } = await inquirer.prompt([
      {
        type: 'password',
        name: 'githubToken',
        message: '📛 GitHub Personal Access Token を入力してください',
        validate: (input) => input.length > 0 || 'Token は空白にはできません',
      },
    ]);

    const { projects } = await inquirer.prompt([
      {
        type: 'checkbox',
        name: 'projects',
        message: '対象プロジェクトを選択してください',
        choices: [
          { name: 'motive-iji3', value: 'motive-iji3' },
          { name: 'motive-iji4', value: 'motive-iji4' },
        ],
        validate: (input) => input.length > 0 || '最低1つ選択してください',
      },
    ]);

    if (projects.length === 0) {
      logError('プロジェクトが選択されていません');
      process.exit(1);
    }

    logSuccess(`対象プロジェクト: ${projects.join(', ')}`);
    logSuccess(`GitHub Owner: ${GITHUB_OWNER}`);

    // 各プロジェクトの処理
    for (const projectId of projects) {
      await processProject(githubToken, projectId);
    }

    console.log(chalk.bold.green(`\n${'='.repeat(60)}`));
    console.log(chalk.bold.green(`  ✓ すべての処理が完了しました`));
    console.log(chalk.bold.green(`${'='.repeat(60)}\n`));

    logInfo(`次のステップ:`);
    console.log(
      chalk.yellow(`  1. Firebase Console で Firestore Database を作成してください`)
    );
    console.log(
      chalk.yellow(`  2. 各リポジトリで 'firebase deploy' を実行してください\n`)
    );

    projects.forEach((projectId) => {
      const repoPath = path.join(
        process.cwd(),
        '..',
        '..',
        projectId
      );
      console.log(
        chalk.yellow(`     cd ${repoPath} && firebase deploy`)
      );
    });

    console.log('');
  } catch (error) {
    logError(`エラーが発生しました: ${error.message}`);
    console.error(error);
    process.exit(1);
  }
}

/**
 * 単一プロジェクトの処理
 */
async function processProject(githubToken, projectId) {
  const siteName = projectId; // Firebase Hosting サイト名
  const repoName = projectId;
  // 出力先: C:\Users\2carmode\Documents\Develoment\{projectId}
  const localRepoPath = path.join(
    __dirname,
    '..',
    '..',
    '..',
    projectId
  );

  console.log('');
  logStep(1, `[${projectId}] リポジトリ作成`);

  // GitHub リポジトリ存在確認
  const repoExists = await githubUtils.repositoryExists(
    githubToken,
    GITHUB_OWNER,
    repoName
  );

  if (repoExists) {
    const { proceed } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'proceed',
        message: `リポジトリ ${repoName} は既に存在します。上書きしますか？`,
        default: false,
      },
    ]);

    if (!proceed) {
      logInfo(`${projectId} をスキップしました`);
      return;
    }
  } else {
    // リポジトリ作成
    await githubUtils.createRepository(
      githubToken,
      GITHUB_OWNER,
      repoName,
      `Motive project - ${projectId}`
    );
  }

  // 既存ローカルリポジトリを削除
  if (fs.existsSync(localRepoPath)) {
    logInfo(`既存のローカルリポジトリを削除しています...`);
    fs.removeSync(localRepoPath);
  }

  logStep(2, `[${projectId}] ソースコード複製`);

  // ソースコードをコピー
  await copyRepository(SOURCE_REPO_PATH, localRepoPath);

  // .git ディレクトリを削除
  fs.removeSync(path.join(localRepoPath, '.git'));
  logSuccess(`.git ディレクトリを削除しました`);

  // Firebase設定入力
  logStep(3, `[${projectId}] Firebase設定入力`);
  const firebaseConfig = await inputFirebaseConfig(projectId);

  // Firebase設定をカスタマイズ
  logStep(4, `[${projectId}] ファイルのカスタマイズ`);
  await firebaseUtils.customizeFirebaseJson(localRepoPath, projectId, siteName);
  await firebaseUtils.customizeFirebaserc(localRepoPath, projectId);
  await firebaseUtils.customizeFirebaseConfig(localRepoPath, firebaseConfig);
  logSuccess(`Firebase設定をカスタマイズしました`);

  // Git初期化＆プッシュ
  logStep(5, `[${projectId}] Git初期化＆プッシュ`);

  try {
    execSync(`cd "${localRepoPath}" && git init`, { stdio: 'inherit' });
    logSuccess(`Git リポジトリを初期化しました`);
  } catch (error) {
    logError(`Git初期化失敗: ${error.message}`);
    throw error;
  }

  const newRepoUrl = `https://github.com/${GITHUB_OWNER}/${repoName}.git`;
  await updateGitRemote(localRepoPath, newRepoUrl);
  await commitAndPush(localRepoPath, projectId, 'main');

  console.log('');
  logSuccess(`${projectId} の処理が完了しました`);
  console.log(
    chalk.green(
      `リポジトリURL: https://github.com/${GITHUB_OWNER}/${repoName}`
    )
  );
  console.log(chalk.green(`ローカルパス: ${localRepoPath}\n`));
}

// スクリプト実行
if (require.main === module) {
  main().catch((error) => {
    logError(`致命的エラー: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { processProject };
