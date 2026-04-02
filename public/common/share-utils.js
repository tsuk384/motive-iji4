/**
 * 共有機能の共通ユーティリティ
 * tracker.js, jibunfta.js, chart-tree.js など複数のページで使用
 */

import { getFirestore, collection, doc, getDocs, getDoc, setDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// グローバル変数の初期化用
let sharedWithUsers = [];
let selectedShareUsers = new Set();
let selectedShareUsersInfo = new Map(); // UID -> {displayName, email} のマップ
let currentViewingUid = null; // 現在表示しているユーザーのUID（nullなら自分）

/**
 * ユーザー切り替えドロップダウンを初期化
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 * @param {string} selectElementId - ドロップダウンのID
 */
export async function initUserSwitcher(uid, db, selectElementId = 'userSwitcherSelect') {
  try {
    const userSwitcherSelect = document.getElementById(selectElementId);
    if (!userSwitcherSelect) return;
    
    // 現在のユーザーのロール情報を取得
    const currentUserRef = doc(db, 'allowed_users', uid);
    const currentUserSnap = await getDoc(currentUserRef);
    const currentUserRole = currentUserSnap.data()?.userSettings?.role || {};
    const currentUserData = currentUserSnap.data() || {};
    const isAdmin = currentUserRole.admin === true;
    const isClientManager = currentUserRole.clientManager === true;
    const isPartner = currentUserRole.partner === true;
    const isClient = currentUserRole.client === true;
    
    // admin の場合：すべてのユーザーを表示（自分以外）
    if (isAdmin) {
      const allowedUsersSnapshot = await getDocs(collection(db, 'allowed_users'));
      sharedWithUsers = [];
      
      allowedUsersSnapshot.forEach(userDoc => {
        const userData = userDoc.data();
        const userRole = userData.userSettings?.role || {};
        
        // 自分以外のすべてのユーザーをリストアップ
        if (userDoc.id !== uid) {
          sharedWithUsers.push({
            uid: userDoc.id,
            displayName: userData.displayName || 'ユーザー',
            email: userData.email || '',
            role: userRole
          });
        }
      });
    } else if (isClientManager) {
      // clientManager の場合：client と clientManager の両方を表示（他のクライアント管理者も閲覧可能にする）
      const allowedUsersSnapshot = await getDocs(collection(db, 'allowed_users'));
      sharedWithUsers = [];
      
      allowedUsersSnapshot.forEach(userDoc => {
        const userData = userDoc.data();
        const userRole = userData.userSettings?.role || {};
        
        // client または clientManager ロール持者（自分以外）をリストアップ
        if ((userRole.client === true || userRole.clientManager === true) && userDoc.id !== uid) {
          sharedWithUsers.push({
            uid: userDoc.id,
            displayName: userData.displayName || 'ユーザー',
            email: userData.email || '',
            role: userRole
          });
        }
      });
    } else if (isPartner) {
      // partner の場合：自分のドキュメントの client_info 配列からクライアント一覧を取得
      const partnerUserRef = doc(db, 'allowed_users', uid);
      const partnerUserSnap = await getDoc(partnerUserRef);
      const clientInfo = partnerUserSnap.data()?.client_info || [];
      
      sharedWithUsers = [];
      
      for (const assignment of clientInfo) {
        const clientId = assignment.assignedClientId || assignment.assignedClient_seq;
        const clientUserRef = doc(db, 'allowed_users', clientId);
        
        try {
          const clientUserSnap = await getDoc(clientUserRef);
          
          if (clientUserSnap.exists()) {
            const userData = clientUserSnap.data();
            const userRole = userData.userSettings?.role || {};
            
            sharedWithUsers.push({
              uid: clientId,
              displayName: userData.displayName || 'ユーザー',
              email: userData.email || '',
              role: userRole,
              isAssignedClient: true  // このパートナーにアサインされたクライアント
            });
          }
        } catch (error) {
          console.warn(`Failed to fetch client ${clientId}:`, error);
        }
      }
    } else if (isClient) {
      // クライアント の場合：自分にアサインされたパートナーのうち、実際に共有を完了したパートナーのみ
      // Step 1: 自分が受け取った共有（shared_data）から共有元のリストを取得
      const sharedDataSnapshot = await getDocs(collection(db, 'allowed_users', uid, 'shared_data'));
      const sharedPartnerIds = new Set();
      
      sharedDataSnapshot.forEach(doc => {
        sharedPartnerIds.add(doc.id); // doc.id = 共有元のUID
      });
      
      // Step 2: アサインされたパートナーのうち、共有を完了したパートナーのみをリストアップ
      const allowedUsersSnapshot = await getDocs(collection(db, 'allowed_users'));
      sharedWithUsers = [];
      
      allowedUsersSnapshot.forEach(userDoc => {
        const userData = userDoc.data();
        const userRole = userData.userSettings?.role || {};
        
        // パートナーロールを持つユーザーのみをチェック
        if (userRole.partner === true && userDoc.id !== uid) {
          const clientInfo = userData.client_info || [];
          
          // このクライアント(uid)がこのパートナーの client_info に含まれているかチェック
          const isAssignedToThisPartner = clientInfo.some(assignment => {
            const clientId = assignment.assignedClientId || assignment.assignedClient_seq;
            return clientId === uid;
          });
          
          // アサインされており、かつ実際に共有を完了している場合のみ
          if (isAssignedToThisPartner && sharedPartnerIds.has(userDoc.id)) {
            sharedWithUsers.push({
              uid: userDoc.id,
              displayName: userData.displayName || 'ユーザー',
              email: userData.email || '',
              role: userRole,
              isAssignedPartner: true  // このクライアントにアサインされたパートナー
            });
          }
        }
      });
    } else {
      // 通常ユーザー：共有データから共有相手のリストを取得
      const sharedDataSnapshot = await getDocs(collection(db, 'allowed_users', uid, 'shared_data'));
      sharedWithUsers = [];
      
      sharedDataSnapshot.forEach(doc => {
        const data = doc.data();
        sharedWithUsers.push({
          uid: doc.id,
          displayName: data.fromDisplayName || 'ユーザー',
          email: data.fromEmail || ''
        });
      });
    }
    
    // ドロップダウンをクリア（最初の「自分」は残す）
    while (userSwitcherSelect.options.length > 1) {
      userSwitcherSelect.removeChild(userSwitcherSelect.lastChild);
    }
    
    // 最初のオプション「自分」を更新（表示名を表示）
    const firstOption = userSwitcherSelect.options[0];
    if (firstOption) {
      let selfDisplayText = `${currentUserData.displayName || 'ユーザー'} (${currentUserData.email || 'メールなし'})`;
      
      // パートナーの場合、ロール情報を追加
      const getRoleDisplayText = (roleObj) => {
        if (!roleObj || typeof roleObj !== 'object') return '';
        const roles = [];
        if (roleObj.admin === true) roles.push('管理者');
        if (roleObj.clientManager === true) roles.push('クライアント管理者');
        if (roleObj.partner === true) roles.push('パートナー');
        if (roleObj.client === true) roles.push('クライアント');
        return roles.length > 0 ? `[${roles.join(', ')}]` : '';
      };
      
      const roleText = getRoleDisplayText(currentUserRole);
      if (roleText) {
        selfDisplayText += ` ${roleText}`;
      }
      
      firstOption.textContent = selfDisplayText;
    }
    
    // ロール表記を日本語に変換する関数
    const getRoleDisplayText = (roleObj) => {
      if (!roleObj || typeof roleObj !== 'object') return '';
      const roles = [];
      if (roleObj.admin === true) roles.push('管理者');
      if (roleObj.clientManager === true) roles.push('クライアント管理者');
      if (roleObj.partner === true) roles.push('パートナー');
      if (roleObj.client === true) roles.push('クライアント');
      return roles.length > 0 ? `[${roles.join(', ')}]` : '';
    };
    
    // 共有相手をドロップダウンに追加
    sharedWithUsers.forEach(user => {
      const option = document.createElement('option');
      option.value = user.uid;
      
      // テキスト構成：表示名 (メール) [ロール] + アサイン情報
      let optionText = `${user.displayName} (${user.email || 'メールなし'})`;
      
      if (user.role) {
        const roleText = getRoleDisplayText(user.role);
        if (roleText) {
          optionText += ` ${roleText}`;
        }
      }
      
      // アサイン関係を表示
      if (user.isAssignedClient === true) {
        optionText += ' 📌アサイン済みクライアント';
      }
      if (user.isAssignedPartner === true) {
        optionText += ' 📌アサイン済みパートナー';
      }
      
      option.textContent = optionText;
      userSwitcherSelect.appendChild(option);
    });
    
    // ドロップダウン変更イベント
    userSwitcherSelect.addEventListener('change', async (e) => {
      const selectedUid = e.target.value;
      currentViewingUid = selectedUid === '' ? null : selectedUid;
      
      // 親スコープのページ切り替え関数があれば呼び出す
      if (typeof window.onUserSwitched === 'function') {
        await window.onUserSwitched(currentViewingUid);
      }
    });
    
    // currentViewingUidが既に設定されている場合（パートナー自動切り替え時）、ドロップダウンに反映
    if (currentViewingUid && currentViewingUid !== '' && currentViewingUid !== uid) {
      console.log('[initUserSwitcher] Reflecting currentViewingUid to dropdown:', currentViewingUid);
      userSwitcherSelect.value = currentViewingUid;
    }
    
    console.log('User switcher initialized with', sharedWithUsers.length, 'users' + (isClientManager ? ' (clientManager mode)' : ''));
  } catch (e) {
    console.error('initUserSwitcher error', e);
  }
}

/**
 * 共有モーダルを開く
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
export async function openShareModal(uid, db) {
  try {
    console.log('[openShareModal] START - uid:', uid, 'db exists:', !!db);
    let shareModal = document.getElementById('shareModal');
    console.log('[openShareModal] shareModal element found:', !!shareModal);
    
    // If shareModal doesn't exist, try to load share-modal.html
    if (!shareModal) {
      console.warn('shareModal not found, attempting to load share-modal.html');
      
      // Try to load from the most likely location
      const shareModalPlaceholder = document.getElementById('shareModal-placeholder');
      console.log('[openShareModal] placeholder found:', !!shareModalPlaceholder, 'innerHTML empty:', shareModalPlaceholder?.innerHTML?.length === 0);
      
      if (shareModalPlaceholder && !shareModalPlaceholder.innerHTML) {
        try {
          // Determine the correct path based on current location
          const isTrackerPage = window.location.pathname.includes('tracker.html') || window.location.pathname.includes('/checkin/');
          const isChartPage = window.location.pathname.includes('chart-tree.html');
          const isFTAPage = window.location.pathname.includes('jibunfta.html') || window.location.pathname.includes('/jibunfta/');
          
          let modalPath;
          if (isTrackerPage) {
            modalPath = '../common/share-modal.html';
          } else if (isChartPage || isFTAPage) {
            modalPath = '../common/share-modal.html';
          } else {
            modalPath = '../common/share-modal.html';
          }
          
          console.log('[openShareModal] fetching from:', modalPath);
          const response = await fetch(modalPath);
          if (response.ok) {
            const html = await response.text();
            console.log('[openShareModal] Share modal HTML loaded successfully, length:', html.length);
            console.log('[openShareModal] HTML contains receivedShareSection:', html.includes('id="receivedShareSection"'));
            console.log('[openShareModal] HTML receivedShareSection display setting:', 
              html.includes('display: none') ? 'HAS display: none' : 'NO display: none'
            );
            
            // Check if receivedShareSection has display: none in the HTML
            const receivedSectionMatch = html.match(/id="receivedShareSection"[^>]*style="([^"]*)"/);
            if (receivedSectionMatch) {
              console.log('[openShareModal] receivedShareSection inline style:', receivedSectionMatch[1]);
            }
            
            shareModalPlaceholder.innerHTML = html;
          } else {
            console.error('[openShareModal] fetch failed with status:', response.status);
          }
        } catch (loadError) {
          console.error('[openShareModal] Failed to load share-modal.html:', loadError);
        }
      }
      
      // Try again to get shareModal
      shareModal = document.getElementById('shareModal');
      console.log('[openShareModal] After loading attempt, shareModal found:', !!shareModal);
      
      if (!shareModal) {
        console.error('shareModal still not found after loading');
        alert('共有モーダルの読み込みに失敗しました。ページを再読み込みしてください。');
        return;
      }
    }
    
    console.log('[openShareModal] Setting display to flex, current display:', shareModal.style.display);
    shareModal.style.display = 'flex';
    console.log('[openShareModal] After setting display, display:', shareModal.style.display);
    
    // Load user list first
    await loadShareUserList(uid, db);
    
    // Load both received and sent shares
    await loadReceivedShares(uid, db);
    await loadSentShares(uid, db);
    
    // Restore previously shared users
    await restorePreviouslySharedUsers(uid, db);
    
    // Register share confirm button event listener (must be after modal is displayed)
    const shareConfirmBtn = document.getElementById('shareConfirmBtn');
    if (shareConfirmBtn) {
      // Remove any existing listeners by cloning
      const newBtn = shareConfirmBtn.cloneNode(true);
      shareConfirmBtn.parentNode.replaceChild(newBtn, shareConfirmBtn);
      
      const updatedBtn = document.getElementById('shareConfirmBtn');
      updatedBtn.addEventListener('click', async () => {
        console.log('[shareConfirmBtn click] Triggered');
        try {
          // Use global getData callback or provide a default one
          const dataCallback = window.getShareDataCallback || (async () => {
            console.log('[shareConfirmBtn] Using default data callback');
            return {};
          });
          
          // Get auth object from window (must be available)
          const auth = window.shareAuth;
          console.log('[shareConfirmBtn] auth object available:', !!auth);
          
          if (!auth) {
            throw new Error('認証情報が利用できません。ページを再読み込みしてください。');
          }
          
          const result = await executeShare(uid, db, auth, dataCallback);
          console.log('[shareConfirmBtn] Share executed, result:', result);
        } catch (error) {
          console.error('[shareConfirmBtn] Error executing share:', error);
          alert('共有に失敗しました: ' + error.message);
        }
      });
      console.log('[openShareModal] Share confirm button event listener registered');
    }
    
    console.log('[openShareModal] COMPLETE');
  } catch (e) {
    console.error('[openShareModal] error:', e);
    alert('共有モーダルを開くのに失敗しました');
  }
}

/**
 * 共有モーダルを閉じる
 */
export function closeShareModal() {
  const shareModal = document.getElementById('shareModal');
  if (shareModal) {
    shareModal.style.display = 'none';
  }
  selectedShareUsers.clear();
  selectedShareUsersInfo.clear();
}

/**
 * allowed_usersコレクションからユーザー一覧を取得して表示
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
export async function loadShareUserList(uid, db) {
  try {
    console.log('[loadShareUserList] START - uid:', uid);
    const userListDiv = document.getElementById('shareUserList');
    if (!userListDiv) {
      console.log('[loadShareUserList] userListDiv not found');
      return;
    }
    
    userListDiv.innerHTML = '<div style="padding: 1rem; text-align: center; color: #999;">ユーザー一覧を読み込み中...</div>';
    
    // 現在のユーザーのロール情報を取得
    const currentUserRef = doc(db, 'allowed_users', uid);
    const currentUserSnap = await getDoc(currentUserRef);
    const currentUserRole = currentUserSnap.data()?.userSettings?.role || {};
    const isAdmin = currentUserRole.admin === true;
    const isPartner = currentUserRole.partner === true;
    
    let allowedUserIds = null;
    
    // admin の場合：すべてのユーザーを表示（制限なし）
    if (isAdmin) {
      allowedUserIds = null; // 制限なし
      console.log('[loadShareUserList] Admin mode - all users allowed');
    } else if (isPartner) {
      // partner の場合：自分のドキュメントの client_info 配列からクライアント一覧を取得
      const partnerUserData = currentUserSnap.data();
      const clientInfo = partnerUserData?.client_info || [];
      allowedUserIds = new Set();
      
      for (const assignment of clientInfo) {
        const clientId = assignment.assignedClientId || assignment.assignedClient_seq;
        allowedUserIds.add(clientId);
      }
      console.log('[loadShareUserList] Partner mode - allowed clients:', Array.from(allowedUserIds));
    }
    
    const snapshot = await getDocs(collection(db, 'allowed_users'));
    console.log('[loadShareUserList] Total users in collection:', snapshot.size);
    const users = [];
    
    // 既に共有済みのUIDs取得
    const sharedWithItems = document.querySelectorAll('.shared-with-user-item');
    console.log('[loadShareUserList] Already shared items found:', sharedWithItems.length);
    const sharedWithUids = new Set();
    sharedWithItems.forEach(item => {
      const btn = item.querySelector('.remove-share-btn');
      if (btn && btn.onclick) {
        const uidMatch = btn.getAttribute('onclick')?.match(/'([^']+)'/);
        if (uidMatch) sharedWithUids.add(uidMatch[1]);
      }
    });
    console.log('[loadShareUserList] Shared with UIDs:', Array.from(sharedWithUids));
    
    snapshot.forEach(doc => {
      const data = doc.data();
      // 自分自身と既に共有済みのユーザーは除外
      if (doc.id !== uid && !sharedWithUids.has(doc.id)) {
        // partner の場合：許可されたクライアントのみ追加（admin は制限なし）
        if (allowedUserIds !== null && !allowedUserIds.has(doc.id)) {
          return;
        }
        
        // userSettings.roleがオブジェクトの場合の対応
        let rolesArray = [];
        const userSettings = data.userSettings || {};
        const roleObj = userSettings.role || data.role || {};
        
        // roleがオブジェクト {admin: true, partner: false, client: false} の場合
        if (typeof roleObj === 'object' && !Array.isArray(roleObj)) {
          rolesArray = Object.keys(roleObj).filter(key => roleObj[key]);
        } else if (Array.isArray(data.roles)) {
          rolesArray = data.roles;
        }
        
        users.push({
          uid: doc.id,
          email: data.email || 'メールアドレスなし',
          displayName: data.displayName || 'ユーザー',
          roles: rolesArray
        });
      }
    });
    
    console.log('[loadShareUserList] Filtered users to display:', users.length);
    console.log('[loadShareUserList] Users:', users.map(u => ({uid: u.uid, name: u.displayName})));
    
    if (users.length === 0) {
      userListDiv.innerHTML = '<div style="padding: 1rem; text-align: center; color: #999;">他のユーザーがいません</div>';
      console.log('[loadShareUserList] No users to display');
      return;
    }
    
    userListDiv.innerHTML = '';
    users.forEach(user => {
      const userItem = document.createElement('div');
      userItem.className = 'share-user-item';
      userItem.id = `share-user-${user.uid}`;
      
      const roleText = user.roles.length > 0 
        ? user.roles.map(r => {
            switch(r) {
              case 'partner': return 'パートナー';
              case 'client': return 'クライアント';
              case 'admin': return '管理者';
              case 'clientManager': return 'クライアント管理者';
              default: return r;
            }
          }).join(', ')
        : 'ロール未設定';
      
      userItem.innerHTML = `
        <input type="checkbox" class="share-user-checkbox" data-uid="${user.uid}">
        <div class="share-user-info">
          <div class="share-user-name">${user.displayName}</div>
          <div class="share-user-email">${user.email}</div>
          <div class="share-user-role">${roleText}</div>
          <div class="share-user-date">-</div>
        </div>
      `;
      userItem.style.display = 'flex';
      userItem.style.alignItems = 'center';
      userItem.style.gap = '0.75rem';
      userItem.style.padding = '0.75rem';
      userItem.style.border = '1px solid #f0e8d0';
      userItem.style.borderRadius = '6px';
      userItem.style.backgroundColor = '#ffffff';
      
      const checkbox = userItem.querySelector('.share-user-checkbox');
      checkbox.addEventListener('change', (e) => {
        e.stopPropagation();
        updateShareSelection(user.uid, checkbox.checked, user);
      });
      
      userItem.addEventListener('click', (e) => {
        if (e.target !== checkbox) {
          checkbox.checked = !checkbox.checked;
          updateShareSelection(user.uid, checkbox.checked, user);
        }
      });
      
      userListDiv.appendChild(userItem);
    });
    
    console.log('[loadShareUserList] COMPLETE - displayed', users.length, 'users');
  } catch (e) {
    console.error('[loadShareUserList] error', e);
    const userListDiv = document.getElementById('shareUserList');
    if (userListDiv) {
      userListDiv.innerHTML = '<div style="padding: 1rem; text-align: center; color: #e74c3c;">ユーザー一覧の読み込みに失敗しました</div>';
    }
  }
}

/**
 * 共有ユーザーの選択状態を更新
 * @param {string} uid - ユーザーUID
 * @param {boolean} isSelected - 選択状態
 */
export function updateShareSelection(uid, isSelected, userData = null) {
  const userItem = document.getElementById(`share-user-${uid}`);
  const checkbox = userItem?.querySelector('.share-user-checkbox');
  
  console.log(`updateShareSelection called: uid=${uid}, isSelected=${isSelected}`);
  
  if (isSelected) {
    selectedShareUsers.add(uid);
    
    // ユーザー情報を取得して保存
    if (userItem) {
      const nameEl = userItem.querySelector('.share-user-name');
      const emailEl = userItem.querySelector('.share-user-email');
      const displayName = nameEl?.textContent || 'ユーザー';
      const email = emailEl?.textContent || '';
      
      selectedShareUsersInfo.set(uid, { displayName, email });
    }
    
    if (userItem) {
      userItem.classList.add('selected');
      console.log('Added selected class to userItem');
    }
    if (checkbox) checkbox.checked = true;
  } else {
    selectedShareUsers.delete(uid);
    selectedShareUsersInfo.delete(uid);
    if (userItem) {
      userItem.classList.remove('selected');
      console.log('Removed selected class from userItem');
    }
    if (checkbox) checkbox.checked = false;
  }
  
  console.log('Current selectedShareUsers:', Array.from(selectedShareUsers));
  updateSelectedUsersList();
}

/**
 * 選択されたユーザーのリストを更新
 */
export function updateSelectedUsersList() {
  const selectedDiv = document.getElementById('selectedUsersList');
  if (!selectedDiv) return;
  
  console.log('updateSelectedUsersList called, count:', selectedShareUsers.size);
  
  if (selectedShareUsers.size === 0) {
    selectedDiv.innerHTML = '<span style="color: #999; font-size: 0.9rem;">ユーザーを選択してください</span>';
    return;
  }
  
  selectedDiv.innerHTML = '';
  selectedShareUsers.forEach(uid => {
    const userInfo = selectedShareUsersInfo.get(uid) || { displayName: 'ユーザー', email: '' };
    const { displayName, email } = userInfo;
    
    const tag = document.createElement('div');
    tag.className = 'selected-user-tag';
    tag.style.cssText = `
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      background: #27ae60;
      color: white;
      padding: 0.4rem 0.8rem;
      border-radius: 4px;
      font-size: 0.85rem;
      margin: 0.25rem;
    `;
    
    const nameSpan = document.createElement('span');
    nameSpan.textContent = `${displayName}${email ? ` (${email})` : ''}`;
    
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.textContent = '×';
    removeBtn.style.cssText = `
      background: none;
      border: none;
      color: white;
      cursor: pointer;
      font-size: 1.2rem;
      padding: 0;
      margin: 0;
      line-height: 1;
    `;
    removeBtn.onclick = () => removeShareSelection(uid);
    
    tag.appendChild(nameSpan);
    tag.appendChild(removeBtn);
    selectedDiv.appendChild(tag);
  });
}

/**
 * 共有選択を削除（グローバル関数として登録される）
 */
export function removeShareSelection(uid) {
  updateShareSelection(uid, false);
}

/**
 * 共有を実行
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 * @param {string} auth - Firebase Auth インスタンス
 * @param {function} getDataCallback - データ取得用のコールバック関数
 */
export async function executeShare(uid, db, auth, getDataCallback) {
  try {
    console.log('[executeShare] START - uid:', uid, 'selectedShareUsers size:', selectedShareUsers.size);
    console.log('[executeShare] selectedShareUsers array:', Array.from(selectedShareUsers));
    
    if (selectedShareUsers.size === 0) {
      alert('共有先のユーザーを選択してください');
      return;
    }
    
    if (!confirm(`${selectedShareUsers.size}人のユーザーに共有します。よろしいですか？`)) {
      console.log('[executeShare] User cancelled the confirm dialog');
      return;
    }
    
    const shareButton = document.getElementById('shareConfirmBtn');
    if (shareButton) {
      shareButton.disabled = true;
      shareButton.textContent = '共有中...';
    }
    
    // コールバック関数でデータを取得
    console.log('[executeShare] Calling getDataCallback...');
    const currentUserData = await getDataCallback();
    console.log('[executeShare] Data retrieved, count:', Object.keys(currentUserData || {}).length);
    
    // 選択されたユーザーに共有
    for (const targetUid of selectedShareUsers) {
      console.log('[executeShare] Sharing with user:', targetUid);
      await shareWithUser(targetUid, uid, db, auth, currentUserData);
      console.log('[executeShare] Share completed with:', targetUid);
    }
    
    console.log('[executeShare] All shares completed');
    alert('共有が完了しました！');
    
    // 共有後にモーダルをリロードして最新の sent_shares を表示
    console.log('[executeShare] Reloading modal to show updated sent shares');
    closeShareModal();
  } catch (e) {
    console.error('[executeShare] error:', e);
    console.error('[executeShare] error stack:', e.stack);
    alert('共有処理中にエラーが発生しました: ' + e.message);
  } finally {
    const shareButton = document.getElementById('shareConfirmBtn');
    if (shareButton) {
      shareButton.disabled = false;
      shareButton.textContent = '共有';
    }
  }
}

/**
 * 特定のユーザーとデータを共有
 * @param {string} targetUid - 共有先ユーザーUID
 * @param {string} fromUid - 共有元ユーザーUID
 * @param {object} db - Firestore DB インスタンス
 * @param {object} auth - Firebase Auth インスタンス
 * @param {object} currentUserData - 共有するデータ
 */
export async function shareWithUser(targetUid, fromUid, db, auth, currentUserData) {
  try {
    if (!auth) {
      throw new Error('認証情報が利用できません');
    }
    
    console.log('[shareWithUser] Sharing with:', targetUid, 'auth user:', auth.currentUser?.email);
    
    // 共有データを保存
    // 共有先ユーザーのドキュメント配下に、共有元ユーザーのデータを保存
    const sharedDataRef = doc(db, 'allowed_users', targetUid, 'shared_data', fromUid);
    await setDoc(sharedDataRef, {
      fromUid: fromUid,
      fromDisplayName: auth.currentUser?.displayName || 'ユーザー',
      fromEmail: auth.currentUser?.email || '',
      ...currentUserData,
      sharedAt: new Date().toISOString(),
      type: currentUserData.type || 'data'
    });
    
    // 共有元ユーザーの sharedWith 配列を更新（重複排除）
    const fromUserRef = doc(db, 'allowed_users', fromUid);
    const fromUserDoc = await getDoc(fromUserRef);
    const currentSharedWith = fromUserDoc.data()?.sharedWith || [];
    
    if (!currentSharedWith.includes(targetUid)) {
      await setDoc(fromUserRef, {
        sharedWith: [...currentSharedWith, targetUid]
      }, { merge: true });
      console.log(`[shareWithUser] Updated sharedWith array for ${fromUid}`);
    }
    
    // 共有元ユーザーの sent_shares サブコレクションに共有相手の情報を保存
    // （loadSentShares用）
    const sentShareRef = doc(db, 'allowed_users', fromUid, 'sent_shares', targetUid);
    
    // 共有先のユーザー情報を取得
    let toUserData = { displayName: 'ユーザー', email: '' };
    try {
      const toUserRef = doc(db, 'allowed_users', targetUid);
      const toUserSnap = await getDoc(toUserRef);
      if (toUserSnap.exists()) {
        const userData = toUserSnap.data();
        toUserData = {
          displayName: userData.displayName || 'ユーザー',
          email: userData.email || ''
        };
      }
    } catch (e) {
      console.log('[shareWithUser] Could not fetch target user data:', e.code);
      // エラーでもデフォルト値で続行
    }
    
    await setDoc(sentShareRef, {
      toUid: targetUid,
      toDisplayName: toUserData.displayName,
      toEmail: toUserData.email,
      sharedAt: new Date().toISOString()
    });
    console.log(`[shareWithUser] Updated sent_shares for ${fromUid} with ${targetUid}`);
    
    console.log(`Shared data with user: ${targetUid}`);
  } catch (e) {
    console.error(`Failed to share with user ${targetUid}:`, e);
    throw e;
  }
}

/**
 * 共有中のユーザー一覧を取得して表示
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
/**
 * 自分が受け取ったシェア（他人からのデータ）を表示
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
export async function loadReceivedShares(uid, db) {
  try {
    console.log('[loadReceivedShares] START - uid:', uid);
    const receivedSection = document.getElementById('receivedShareSection');
    const receivedList = document.getElementById('receivedShareList');
    
    // Ensure receivedSection is shown by default
    if (receivedSection && receivedSection.style.display === 'none') {
      console.log('[loadReceivedShares] Removing inline display: none from receivedSection');
      receivedSection.style.display = '';
    }
    
    console.log('[loadReceivedShares] Elements found:', {
      receivedSection: !!receivedSection,
      receivedList: !!receivedList,
      receivedSectionDisplay: receivedSection?.style.display,
      receivedSectionInlineStyle: receivedSection?.getAttribute('style'),
      receivedSectionHTML: receivedSection?.outerHTML.substring(0, 200)
    });
    
    if (!receivedSection || !receivedList) {
      console.log('[loadReceivedShares] receivedSection or receivedList not found');
      return;
    }
    
    // 現在のユーザーのロール情報を取得
    const currentUserRef = doc(db, 'allowed_users', uid);
    const currentUserSnap = await getDoc(currentUserRef);
    const currentUserRole = currentUserSnap.data()?.userSettings?.role || {};
    const isAdmin = currentUserRole.admin === true;
    const isClientManager = currentUserRole.clientManager === true;
    const isPartner = currentUserRole.partner === true;
    
    let sharedUsers = [];
    
    if (isAdmin) {
      // admin の場合：すべてのユーザーを表示（自分以外）
      const allowedUsersSnapshot = await getDocs(collection(db, 'allowed_users'));
      
      allowedUsersSnapshot.forEach(userDoc => {
        const userData = userDoc.data();
        const userRole = userData.userSettings?.role || {};
        
        // 自分以外のすべてのユーザーをリストアップ
        if (userDoc.id !== uid) {
          sharedUsers.push({
            uid: userDoc.id,
            fromDisplayName: userData.displayName || 'ユーザー',
            fromEmail: userData.email || '',
            roles: userRole  // ロール情報を追加
          });
        }
      });
      console.log('[loadReceivedShares] admin mode - found all users:', sharedUsers.length);
    } else if (isClientManager) {
      // clientManager の場合：すべての client ユーザーを表示
      const allowedUsersSnapshot = await getDocs(collection(db, 'allowed_users'));
      
      allowedUsersSnapshot.forEach(userDoc => {
        const userData = userDoc.data();
        const userRole = userData.userSettings?.role || {};
        
        // client ロール持者（自分以外）をリストアップ
        if (userRole.client === true && userDoc.id !== uid) {
          sharedUsers.push({
            uid: userDoc.id,
            fromDisplayName: userData.displayName || 'ユーザー',
            fromEmail: userData.email || '',
            roles: userRole  // ロール情報を追加
          });
        }
      });
      console.log('[loadReceivedShares] clientManager mode - found clients:', sharedUsers.length);
    } else if (isPartner) {
      // partner の場合：自分のドキュメントの client_info 配列からクライアント一覧を取得
      const partnerUserData = currentUserSnap.data();
      const clientInfo = partnerUserData?.client_info || [];
      
      for (const assignment of clientInfo) {
        const clientId = assignment.assignedClientId || assignment.assignedClient_seq;
        const clientUserRef = doc(db, 'allowed_users', clientId);
        
        try {
          const clientUserSnap = await getDoc(clientUserRef);
          
          if (clientUserSnap.exists()) {
            const userData = clientUserSnap.data();
            const userRole = userData.userSettings?.role || {};
            
            sharedUsers.push({
              uid: clientId,
              fromDisplayName: userData.displayName || 'ユーザー',
              fromEmail: userData.email || '',
              roles: userRole
            });
          }
        } catch (error) {
          console.warn(`Failed to fetch client ${clientId}:`, error);
        }
      }
      console.log('[loadReceivedShares] partner mode - found assigned clients:', sharedUsers.length);
    } else {
      // 通常ユーザー：自分が受け取ったシェア: allowed_users/{uid}/shared_data
      const sharedDataSnapshot = await getDocs(collection(db, 'allowed_users', uid, 'shared_data'));
      console.log('[loadReceivedShares] Received shares count:', sharedDataSnapshot.size);
      
      // シェアデータをすべて取得してから処理
      const promises = [];
      sharedDataSnapshot.forEach(doc => {
        const data = doc.data();
        const promise = (async () => {
          let displayName = data.fromDisplayName || 'ユーザー';
          let email = data.fromEmail || '';
          let roles = data.roles || null;
          
          // displayName が空またはデフォルト値の場合、または roles がない場合、実際のユーザー情報を取得
          if (!data.fromDisplayName || data.fromDisplayName === 'ユーザー' || !data.roles) {
            try {
              const userDoc = await getDoc(doc(db, 'allowed_users', doc.id));
              if (userDoc.exists()) {
                const userData = userDoc.data();
                displayName = userData.displayName || data.fromDisplayName || 'ユーザー';
                email = userData.email || data.fromEmail || '';
                const fetchedRole = userData.userSettings?.role || data.roles || null;
                console.log('[loadReceivedShares] Fetched role from Firestore:', doc.id, 'fetchedRole:', fetchedRole, 'type:', typeof fetchedRole);
                roles = fetchedRole;
              }
            } catch (err) {
              console.warn('[loadReceivedShares] Failed to fetch user data for', doc.id, err);
            }
          }
          
          console.log('[loadReceivedShares] Final roles for', doc.id, ':', roles, 'type:', typeof roles);
          
          return {
            uid: doc.id,
            fromDisplayName: displayName,
            fromEmail: email,
            roles: roles
          };
        })();
        promises.push(promise);
      });
      
      const results = await Promise.all(promises);
      sharedUsers.push(...results);
    }
    
    if (sharedUsers.length === 0) {
      console.log('[loadReceivedShares] No received shares - keeping section visible (default display)');
      // Ensure default message is displayed
      receivedList.innerHTML = `
        <div style="padding: 0.75rem; text-align: center; color: #666; font-size: 0.9rem;">
          今のところ、データを共有してくれたユーザーはいません
        </div>
      `;
      console.log('[loadReceivedShares] Default message set in receivedList');
      return;
    }
    
    console.log('[loadReceivedShares] Displaying', sharedUsers.length, 'received shares');
    receivedSection.style.display = 'block';
    receivedList.innerHTML = '';
    console.log('[loadReceivedShares] receivedSection.style.display set to:', receivedSection.style.display);
    console.log('[loadReceivedShares] sharedUsers array:', JSON.stringify(sharedUsers));
    
    sharedUsers.forEach((user, index) => {
      console.log(`[loadReceivedShares] Processing user ${index}:`, user);
      const userItem = document.createElement('div');
      userItem.className = 'share-user-item';
      userItem.style.display = 'flex';
      userItem.style.justifyContent = 'space-between';
      userItem.style.alignItems = 'flex-start';
      userItem.style.padding = '0.75rem';
      userItem.style.border = '1px solid #d0e8f2';
      userItem.style.borderRadius = '6px';
      userItem.style.backgroundColor = '#ffffff';
      userItem.style.gap = '1rem';
      
      // ロール情報をフォーマット
      let roleText = '-';
      if (user.roles) {
        console.log('[loadReceivedShares] Processing roles for', user.uid, 'roles:', user.roles, 'type:', typeof user.roles);
        if (typeof user.roles === 'object' && !Array.isArray(user.roles)) {
          const roles = [];
          if (user.roles.admin === true) roles.push('管理者');
          if (user.roles.clientManager === true) roles.push('クライアント管理者');
          if (user.roles.partner === true) roles.push('パートナー');
          if (user.roles.client === true) roles.push('クライアント');
          roleText = roles.length > 0 ? roles.join(', ') : '-';
        }
      }
      
      const sharedDate = new Date(user.sharedAt || new Date());
      const formattedDate = sharedDate.toLocaleDateString('ja-JP', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
      
      userItem.innerHTML = `
        <div class="share-user-info" style="flex: 1;">
          <div class="share-user-name">${user.fromDisplayName}</div>
          <div class="share-user-email">${user.fromEmail || '(メールアドレスなし)'}</div>
          <div class="share-user-role">${roleText}</div>
          <div class="share-user-date">${formattedDate}</div>
        </div>
      `;
      
      console.log(`[loadReceivedShares] Created userItem HTML:`, userItem.innerHTML.substring(0, 100));
      console.log(`[loadReceivedShares] userItem display style before append:`, userItem.style.display);
      console.log(`[loadReceivedShares] userItem classes:`, userItem.className);
      
      console.log(`[loadReceivedShares] Appending userItem for ${user.fromDisplayName}, receivedList exists:`, !!receivedList);
      receivedList.appendChild(userItem);
      console.log(`[loadReceivedShares] After append, receivedList children count:`, receivedList.children.length);
      console.log(`[loadReceivedShares] receivedList.style.display:`, receivedList.style.display);
      console.log(`[loadReceivedShares] receivedList computed display:`, window.getComputedStyle(receivedList).display);
      console.log(`[loadReceivedShares] Last child HTML length:`, receivedList.lastChild?.innerHTML?.length || 0);
    });
    
    console.log('[loadReceivedShares] COMPLETE - displayed', sharedUsers.length, 'users');
  } catch (e) {
    console.error('[loadReceivedShares] error:', e);
    console.error('[loadReceivedShares] error code:', e.code);
    console.error('[loadReceivedShares] error message:', e.message);
  }
}

/**
 * 自分がシェアした相手を表示
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
export async function loadSentShares(uid, db) {
  try {
    console.log('[loadSentShares] START - uid:', uid);
    const sentSection = document.getElementById('sentShareSection');
    const sentList = document.getElementById('sentShareList');
    const shareUserListContainer = document.getElementById('shareUserListContainer');
    
    // Reset sentSection display (may have display: none in old cached HTML)
    if (sentSection && sentSection.style.display === 'none') {
      console.log('[loadSentShares] Resetting sentSection display to default');
      sentSection.style.display = '';
    }
    
    if (!sentSection || !sentList) {
      console.log('[loadSentShares] sentSection or sentList not found');
      return;
    }
    
    // 自分がシェアした相手を見つけるため、allowed_users/{uid}/sent_shares を使用
    // （セキュリティルール対策：自分の情報を自分で読む）
    const sentSharesSnapshot = await getDocs(collection(db, 'allowed_users', uid, 'sent_shares'));
    console.log('[loadSentShares] sent_shares count:', sentSharesSnapshot.size);
    console.log('[loadSentShares] sent_shares path:', `allowed_users/${uid}/sent_shares`);
    
    if (sentSharesSnapshot.empty) {
      console.log('[loadSentShares] Snapshot is empty, checking if collection exists...');
      console.log('[loadSentShares] No sent_shares collection or documents');
      // セクションを表示してデフォルトメッセージを表示
      sentSection.style.display = 'block';
      sentList.innerHTML = `
        <div style="padding: 0.75rem; text-align: center; color: #666; font-size: 0.9rem;">
          まだ誰ともデータを共有していません
        </div>
      `;
      // 候補リストを表示
      if (shareUserListContainer) shareUserListContainer.style.display = 'block';
      return;
    }
    
    const sentUsers = [];
    // シェアデータをすべて取得してから処理
    const promises = [];
    sentSharesSnapshot.forEach(docSnap => {
      const data = docSnap.data();
      const promise = (async () => {
        let toDisplayName = data.toDisplayName || 'ユーザー';
        let toEmail = data.toEmail || '';
        let roles = data.roles || null;
        
        // displayName が空またはデフォルト値の場合、またはロール情報がない場合、実際のユーザー情報を取得
        if (!data.toDisplayName || data.toDisplayName === 'ユーザー' || !data.roles) {
          try {
            const userDoc = await getDoc(doc(db, 'allowed_users', docSnap.id));
            if (userDoc.exists()) {
              const userData = userDoc.data();
              toDisplayName = userData.displayName || data.toDisplayName || 'ユーザー';
              toEmail = userData.email || data.toEmail || '';
              const fetchedRole = userData.userSettings?.role || data.roles || null;
              console.log('[loadSentShares] Fetched role from Firestore:', docSnap.id, 'fetchedRole:', fetchedRole, 'type:', typeof fetchedRole);
              roles = fetchedRole;
            }
          } catch (err) {
            console.warn('[loadSentShares] Failed to fetch user data for', docSnap.id, err);
          }
        }
        
        console.log('[loadSentShares] Final roles for', docSnap.id, ':', roles, 'type:', typeof roles);
        
        return {
          uid: docSnap.id,
          toDisplayName: toDisplayName,
          toEmail: toEmail,
          roles: roles,
          sharedAt: data.sharedAt || new Date().toISOString()
        };
      })();
      promises.push(promise);
    });
    
    const results = await Promise.all(promises);
    sentUsers.push(...results);
    
    results.forEach(result => {
      console.log('[loadSentShares] Found sent share:', result.uid, 'toDisplayName:', result.toDisplayName);
    });
    
    console.log('[loadSentShares] Total sentUsers:', sentUsers.length);
    
    if (sentUsers.length === 0) {
      console.log('[loadSentShares] No sent shares to display');
      // セクションを表示してデフォルトメッセージを表示
      sentSection.style.display = 'block';
      sentList.innerHTML = `
        <div style="padding: 0.75rem; text-align: center; color: #666; font-size: 0.9rem;">
          まだ誰ともデータを共有していません
        </div>
      `;
      // 候補リストを表示
      if (shareUserListContainer) shareUserListContainer.style.display = 'block';
      return;
    }
    
    sentSection.style.display = 'block';
    // 候補リストはいつも表示 - ユーザーが追加で選択できるように
    if (shareUserListContainer) shareUserListContainer.style.display = 'block';
    sentList.innerHTML = '';
    
    sentUsers.forEach(user => {
      const userItem = document.createElement('div');
      userItem.className = 'share-user-item';
      userItem.style.display = 'flex';
      userItem.style.justifyContent = 'space-between';
      userItem.style.alignItems = 'flex-start';
      userItem.style.padding = '0.75rem';
      userItem.style.border = '1px solid #d0f0d0';
      userItem.style.borderRadius = '6px';
      userItem.style.backgroundColor = '#ffffff';
      userItem.style.gap = '1rem';
      
      const sharedDate = new Date(user.sharedAt);
      const formattedDate = sharedDate.toLocaleDateString('ja-JP', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
      
      // toDisplayNameが未設定の場合は、候補リストから取得
      const displayName = user.toDisplayName || getDisplayNameFromUserList(user.uid);
      const displayEmail = user.toEmail || getEmailFromUserList(user.uid);
      
      console.log('[loadSentShares] Rendering user:', {
        uid: user.uid,
        toDisplayName: user.toDisplayName,
        displayName: displayName,
        toEmail: user.toEmail,
        displayEmail: displayEmail,
        roles: user.roles
      });
      
      // ロール情報をフォーマット
      let roleText = '-';
      if (user.roles) {
        console.log('[loadSentShares] Processing roles for', user.uid, 'roles:', user.roles, 'type:', typeof user.roles);
        if (typeof user.roles === 'object' && !Array.isArray(user.roles)) {
          const roles = [];
          if (user.roles.admin === true) roles.push('管理者');
          if (user.roles.clientManager === true) roles.push('クライアント管理者');
          if (user.roles.partner === true) roles.push('パートナー');
          if (user.roles.client === true) roles.push('クライアント');
          roleText = roles.length > 0 ? roles.join(', ') : '-';
        }
      }
      
      userItem.innerHTML = `
        <div class="share-user-info" style="flex: 1;">
          <div class="share-user-name">${displayName}</div>
          <div class="share-user-email">${displayEmail || '(メールアドレスなし)'}</div>
          <div class="share-user-role">${roleText}</div>
          <div class="share-user-date">${formattedDate}</div>
        </div>
        <button class="remove-share-btn" onclick="window.shareUtilsRemoveSharedUser('${user.uid}')" style="padding: 0.5rem 0.75rem; background: #e74c3c; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 0.85rem; font-weight: 600; white-space: nowrap; margin-left: 1rem;">共有解除</button>
      `;
      
      sentList.appendChild(userItem);
    });
    
    console.log('[loadSentShares] COMPLETE');
  } catch (e) {
    console.error('[loadSentShares] error:', e);
    console.error('[loadSentShares] error code:', e.code);
    console.error('[loadSentShares] error message:', e.message);
  }
}

/**
 * 候補リストからdisplayNameを取得（キャッシュ用）
 * @param {string} uid - ユーザーUID
 */
function getDisplayNameFromUserList(uid) {
  const userItem = document.getElementById(`share-user-${uid}`);
  if (userItem) {
    const nameEl = userItem.querySelector('.share-user-name');
    if (nameEl) return nameEl.textContent;
  }
  return 'ユーザー';
}

/**
 * 候補リストからemailを取得（キャッシュ用）
 * @param {string} uid - ユーザーUID
 */
function getEmailFromUserList(uid) {
  const userItem = document.getElementById(`share-user-${uid}`);
  if (userItem) {
    const emailEl = userItem.querySelector('.share-user-email');
    if (emailEl) return emailEl.textContent;
  }
  return '';
}

/**
 * 旧関数（互換性のため残す）- 自分がシェアした相手を表示
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
export async function loadSharedWithUsers(uid, db) {
  // 新しい関数に委譲
  return await loadSentShares(uid, db);
}

/**
 * 前回共有したユーザーをモーダルで復元・チェック
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 */
export async function restorePreviouslySharedUsers(uid, db) {
  try {
    console.log('[restorePreviouslySharedUsers] START - uid:', uid);
    
    // 現在のユーザーのドキュメントから sharedWith 配列を取得
    const userDocRef = doc(db, 'allowed_users', uid);
    const userDoc = await getDoc(userDocRef);
    
    if (!userDoc.exists()) {
      console.log('[restorePreviouslySharedUsers] User document not found');
      return;
    }
    
    const sharedToUserIds = userDoc.data()?.sharedWith || [];
    console.log('[restorePreviouslySharedUsers] Previously shared users:', sharedToUserIds);
    
    // UIに反映：チェックボックスをチェック状態にして、selectedShareUsers に追加
    sharedToUserIds.forEach(targetUid => {
      updateShareSelection(targetUid, true);
    });
    
    console.log('[restorePreviouslySharedUsers] COMPLETE');
  } catch (e) {
    console.error('[restorePreviouslySharedUsers] error:', e);
    // エラーでも続行（権限エラーの場合など）
  }
}

/**
 * 共有を解除
 * @param {string} uid - 共有元ユーザーUID（共有を解除する側）
 * @param {object} db - Firestore DB インスタンス
 * @param {string} targetUid - 共有解除される相手UID
 */
export async function removeSharedUser(uid, db, targetUid) {
  try {
    if (!confirm(`このユーザーとの共有を解除します。よろしいですか？`)) {
      return;
    }
    
    console.log('[removeSharedUser] START - uid:', uid, 'targetUid:', targetUid);
    
    // 1. 共有先の shared_data を削除（ここが重要！）
    const sharedDataRef = doc(db, 'allowed_users', targetUid, 'shared_data', uid);
    await deleteDoc(sharedDataRef);
    console.log('[removeSharedUser] Deleted shared_data document from targetUid');
    
    // 2. sent_shares/{targetUid} を削除
    const sentShareRef = doc(db, 'allowed_users', uid, 'sent_shares', targetUid);
    await deleteDoc(sentShareRef);
    console.log('[removeSharedUser] Deleted sent_shares document');
    
    // 3. sharedWith 配列から targetUid を削除
    const userDocRef = doc(db, 'allowed_users', uid);
    const userDoc = await getDoc(userDocRef);
    const currentSharedWith = userDoc.data()?.sharedWith || [];
    const updatedSharedWith = currentSharedWith.filter(id => id !== targetUid);
    
    await setDoc(userDocRef, {
      sharedWith: updatedSharedWith
    }, { merge: true });
    console.log('[removeSharedUser] Updated sharedWith array');
    
    alert('共有を解除しました');
    
    // モーダルを再度開いて更新
    await openShareModal(uid, db);
    console.log('[removeSharedUser] COMPLETE');
  } catch (e) {
    console.error('[removeSharedUser] error:', e);
    alert('共有の解除に失敗しました: ' + e.message);
  }
}

/**
 * グローバルスコープに関数を登録（HTMLのoclick属性から呼び出すため）
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 * @param {object} auth - Firebase Auth インスタンス
 * @param {function} getDataCallback - データ取得コールバック関数
 */
export function registerGlobalFunctions(uid, db, auth, getDataCallback) {
  window.shareUtilsRemoveShareSelection = removeShareSelection;
  window.shareUtilsRemoveSharedUser = (fromUid) => removeSharedUser(uid, db, fromUid);
  
  // 共有機能に必要な認証情報とコールバックを登録
  if (auth) {
    window.shareAuth = auth;
  }
  if (getDataCallback) {
    window.getShareDataCallback = getDataCallback;
  }
}

/**
 * 共有相手のデータを取得（共通ロジック）
 * @param {string} uid - 現在のログインユーザーUID
 * @param {object} db - Firestore DB インスタンス
 * @param {string} viewingUid - 表示しているユーザーのUID
 * @param {string} collectionPath - Firestoreのコレクションパス
 */
export async function getSharedData(uid, db, viewingUid, collectionPath) {
  if (!viewingUid) {
    return null; // 自分のデータの場合はnullを返す
  }
  
  try {
    const sharedDataRef = doc(db, 'allowed_users', uid, 'shared_data', viewingUid);
    const sharedDataSnap = await getDoc(sharedDataRef);
    
    if (sharedDataSnap.exists()) {
      const sharedData = sharedDataSnap.data();
      return sharedData[collectionPath] || null;
    }
    return null;
  } catch (e) {
    console.error(`Failed to get shared data from ${collectionPath}:`, e);
    return null;
  }
}

/**
 * クライアント閲覧権限をチェック
 * 
 * @param {string} currentUid - 現在ログインしているユーザーUID
 * @param {string} viewingUid - 閲覧対象のユーザーUID
 * @param {object} currentUserRole - 現在のユーザーのロール情報 {admin, partner, client, clientManager}
 * @param {object} db - Firestore DB インスタンス
 * @returns {Promise<{canView: boolean, readOnly: boolean, reason: string}>} 
 *   - canView: 閲覧可能か
 *   - readOnly: 読み取り専用か（編集不可）
 *   - reason: 理由
 */
export async function checkClientViewingPermission(currentUid, viewingUid, currentUserRole, db) {
  // 自分のデータを見ている場合は全権限
  if (currentUid === viewingUid) {
    return {
      canView: true,
      readOnly: false,
      reason: 'Own data'
    };
  }
  
  // admin: すべてのクライアントデータを読み取り専用で表示可能
  // （自分のデータ以外は編集不可）
  if (currentUserRole?.admin === true) {
    return {
      canView: true,
      readOnly: true,
      reason: 'Admin can view all (read-only)'
    };
  }
  
  // clientManager: すべてのクライアントデータを読み取り専用で表示可能
  // （自分のデータ以外は編集不可）
  if (currentUserRole?.clientManager === true) {
    return {
      canView: true,
      readOnly: true,
      reason: 'Client manager can view all clients (read-only)'
    };
  }
  
  // partner: アサインされたクライアントのデータのみ読み取り専用で表示可能
  if (currentUserRole?.partner === true) {
    try {
      const partnerRef = doc(db, 'allowed_users', currentUid);
      const partnerSnap = await getDoc(partnerRef);
      const clientInfo = partnerSnap.data()?.client_info || [];
      
      // アサインされたクライアントのUIDを確認
      const assignedClientUids = clientInfo.map(c => c.assignedClientId || c.assignedClient_seq);
      
      if (assignedClientUids.includes(viewingUid)) {
        return {
          canView: true,
          readOnly: true,
          reason: 'Partner can view assigned client (read-only)'
        };
      }
    } catch (error) {
      console.error('Failed to check partner client assignment:', error);
    }
  }
  
  // 権限なし
  return {
    canView: false,
    readOnly: false,
    reason: 'No permission to view this user\'s data'
  };
}

/**
 * クライアント編集権限をチェック
 * 
 * @param {string} currentUid - 現在ログインしているユーザーUID
 * @param {string} targetUid - 編集対象のユーザーUID
 * @param {object} currentUserRole - 現在のユーザーのロール情報
 * @param {object} db - Firestore DB インスタンス
 * @returns {Promise<{canEdit: boolean, reason: string}>}
 */
export async function checkClientEditPermission(currentUid, targetUid, currentUserRole, db) {
  // 自分のデータは常に編集可能
  if (currentUid === targetUid) {
    return {
      canEdit: true,
      reason: 'Own data'
    };
  }
  
  // 自分のデータ以外は、すべてのロール（admin, clientManager, partner）で編集不可
  // （共有されたトラッカーは読み取り専用）
  return {
    canEdit: false,
    reason: 'Shared tracker data is read-only'
  };
}
