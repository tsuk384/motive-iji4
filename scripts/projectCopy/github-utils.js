const axios = require('axios');

/**
 * GitHub リポジトリを作成
 * @param {string} token - GitHub Personal Access Token
 * @param {string} owner - オーナー (ユーザー名または Organization)
 * @param {string} repoName - リポジトリ名
 * @param {string} description - リポジトリ説明
 * @returns {Promise<object>} リポジトリ情報
 */
async function createRepository(token, owner, repoName, description = '') {
  try {
    const response = await axios.post(
      `https://api.github.com/user/repos`,
      {
        name: repoName,
        description: description,
        private: false,
        auto_init: false,
      },
      {
        headers: {
          Authorization: `token ${token}`,
          Accept: 'application/vnd.github.v3+json',
        },
      }
    );

    console.log(`✓ リポジトリ作成成功: ${response.data.html_url}`);
    return response.data;
  } catch (error) {
    if (error.response?.status === 422) {
      throw new Error(`リポジトリ '${repoName}' は既に存在します`);
    }
    throw new Error(
      `GitHub API エラー: ${error.response?.data?.message || error.message}`
    );
  }
}

/**
 * リポジトリ情報を取得
 * @param {string} token - GitHub Personal Access Token
 * @param {string} owner - オーナー
 * @param {string} repoName - リポジトリ名
 * @returns {Promise<object>} リポジトリ情報
 */
async function getRepository(token, owner, repoName) {
  try {
    const response = await axios.get(
      `https://api.github.com/repos/${owner}/${repoName}`,
      {
        headers: {
          Authorization: `token ${token}`,
          Accept: 'application/vnd.github.v3+json',
        },
      }
    );
    return response.data;
  } catch (error) {
    throw new Error(
      `リポジトリ取得失敗: ${error.response?.data?.message || error.message}`
    );
  }
}

/**
 * リポジトリが存在するか確認
 * @param {string} token - GitHub Personal Access Token
 * @param {string} owner - オーナー
 * @param {string} repoName - リポジトリ名
 * @returns {Promise<boolean>}
 */
async function repositoryExists(token, owner, repoName) {
  try {
    await getRepository(token, owner, repoName);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  createRepository,
  getRepository,
  repositoryExists,
};
