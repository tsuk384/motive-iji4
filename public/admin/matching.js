// matching.js - パートナー・クライアント マッチング管理
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, getDocs, doc, getDoc, updateDoc, setDoc, deleteDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let app, auth, db;
let currentUser = null;
let partnersData = [];
let clientsData = [];
let selectedPartner = null;
let selectedClient = null;

// 初期化
async function init() {
    try {
        // Firebase設定を読み込み
        const resp = await fetch('../common/firebase-config.json');
        const cfg = await resp.json();
        app = initializeApp(cfg);
        auth = getAuth(app);
        db = getFirestore(app);

        // HeaderLoaderをインポート
        const { default: HeaderLoader } = await import('../common/header-loader.js');
        await HeaderLoader.loadHeader('#header-placeholder');

        // 認証状態を監視
        onAuthStateChanged(auth, async (user) => {
            if (!user) {
                showNoAccessMessage('ログインが必要です');
                return;
            }

            console.log('ユーザーログイン:', user.email);

            try {
                // ユーザー情報を取得（users ではなく allowed_users から）
                const userDoc = await getDoc(doc(db, 'allowed_users', user.uid));
                currentUser = {
                    uid: user.uid,
                    email: user.email,
                    ...(userDoc.exists() ? userDoc.data() : {})
                };

                console.log('ユーザー情報:', currentUser);
                console.log('ユーザーロール:', currentUser.userSettings?.role);

                // 管理者チェック
                if (!isAdmin(currentUser)) {
                    showNoAccessMessage('このページにアクセスする権限がありません。管理者のみアクセスできます。');
                    return;
                }

                console.log('✓ 管理者として認証されました');
                
                // ヘッダーにユーザー情報を表示
                const userStatusEl = document.getElementById('user-status');
                if (userStatusEl) {
                    const roleStr = currentUser.userSettings?.role
                        ? Object.keys(currentUser.userSettings.role)
                            .filter(key => currentUser.userSettings.role[key])
                            .map(role => {
                                switch(role) {
                                    case 'admin': return '管理者';
                                    case 'partner': return 'パートナー';
                                    case 'client': return 'クライアント';
                                    default: return role;
                                }
                            })
                            .join(', ')
                        : '';
                    userStatusEl.textContent = (user.displayName || user.email) + (roleStr ? ` (${roleStr})` : '');
                }
                
                // ログアウトボタンを表示
                const logoutBtn = document.getElementById('logout-btn');
                if (logoutBtn) {
                    logoutBtn.style.display = '';
                    logoutBtn.addEventListener('click', async () => {
                        try {
                            await signOut(auth);
                            window.location.href = '/auth/auth.html';
                        } catch (error) {
                            console.error('ログアウトエラー:', error);
                        }
                    });
                }
                
                // ヘッダーに管理者リンクを表示
                showAdminLinks();

                // コンテンツを表示
                document.getElementById('content-container').style.display = 'block';
                await loadPartnersAndClients();
                setupEventListeners();
                
                // 初期状態で未選択メッセージを表示
                displayEmptyDetailsMessage();

            } catch (error) {
                console.error('ユーザー情報取得エラー:', error);
                showNoAccessMessage('ユーザー情報の取得に失敗しました');
            }
        });

    } catch (error) {
        console.error('初期化エラー:', error);
        showErrorMessage('初期化に失敗しました: ' + error.message);
    }
}

// 管理者判定
function isAdmin(user) {
    // allowed_users に格納されている userSettings.role.admin フラグを確認
    return user && user.userSettings?.role?.admin === true;
}

// アクセス拒否メッセージ表示
function showNoAccessMessage(message) {
    const container = document.getElementById('no-access-container');
    container.innerHTML = `
        <div class="no-access">
            <div class="no-access-content">
                <h2>⛔ アクセスが拒否されました</h2>
                <p>${message}</p>
                <p style="margin-top: 16px;">
                    <a href="/" style="color: #667eea;">ホームに戻る</a>
                </p>
            </div>
        </div>
    `;
}

// パートナーとクライアントデータを読み込み
async function loadPartnersAndClients() {
    try {
        document.getElementById('partners-container').innerHTML = '<div class="loading"><div class="spinner"></div>読み込み中...</div>';
        document.getElementById('clients-container').innerHTML = '<div class="loading"><div class="spinner"></div>読み込み中...</div>';

        // allowed_usersコレクションから全ドキュメントを取得
        const querySnapshot = await getDocs(collection(db, 'allowed_users'));
        
        partnersData = [];
        clientsData = [];

        // forEach は async/await を扱いにくいため、明示的な for-of ループでサブドキュメントを確認
        for (const docSnap of querySnapshot.docs) {
            const data = docSnap.data();
            const docId = docSnap.id;

            // まずドキュメント内の userSettings.role を参照
            let userRole = data.userSettings?.role;
            let roleSource = userRole ? 'top-level' : 'none';

            // top-level に role がなければサブドキュメント allowed_users/{uid}/userSettings/role を試す
            if (!userRole) {
                try {
                    const roleDoc = await getDoc(doc(db, 'allowed_users', docId, 'userSettings', 'role'));
                    if (roleDoc.exists()) {
                        userRole = roleDoc.data();
                        roleSource = 'subdoc';
                    } else {
                        userRole = {};
                    }
                } catch (e) {
                    console.warn('role subdoc read failed for', docId, e);
                    userRole = {};
                }
            }

            console.log(`ドキュメント: ${docId}, roleSource: ${roleSource}, partner: ${userRole.partner}, client: ${userRole.client}, clientManager: ${userRole.clientManager}, name: ${data.displayName}`);

            // roleフィールドでパートナーとクライアントを分類
            // partner: true がパートナー、client: true がクライアント
            // 管理者ユーザーは一覧に表示しない
            if (userRole.partner === true && userRole.admin !== true) {
                partnersData.push({
                    id: docId,
                    name: data.displayName || 'パートナー ' + docId,
                    email: data.email || '',
                    seqId: data.seqId || docId,
                    client_info: data.client_info || [],
                    ...data
                });
            } else if (userRole.partner === true && userRole.admin === true) {
                console.log(`スキップ: ${docId} は partner=true だが admin=true のため一覧表示を除外`);
            }

            if ((userRole.client === true || userRole.clientManager === true) && userRole.admin !== true) {
                clientsData.push({
                    id: docId,
                    name: data.displayName || 'クライアント ' + docId,
                    email: data.email || '',
                    seqId: data.seqId || docId,
                    partner_info: data.partner_info || [],
                    // クライアント管理者判定フラグ
                    isClientManager: userRole.clientManager === true,
                    ...data
                });
            } else if ((userRole.client === true || userRole.clientManager === true) && userRole.admin === true) {
                console.log(`スキップ: ${docId} は client/clientManager=true だが admin=true のため一覧表示を除外`);
            }
        }

        console.log(`パートナー数: ${partnersData.length}, クライアント数: ${clientsData.length}`);

        // 初期表示
        renderPartnersList(partnersData);
        renderClientsList(clientsData);

    } catch (error) {
        console.error('データ読み込みエラー:', error);
        showErrorMessage('データの読み込みに失敗しました');
    }
}

// パートナーリストを描画
function renderPartnersList(partners) {
    const container = document.getElementById('partners-container');
    
    if (partners.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>🔍 パートナーが登録されていません</p>
            </div>
        `;
        return;
    }

    container.innerHTML = partners.map(partner => `
        <div class="list-item ${selectedPartner?.id === partner.id ? 'selected' : ''}" 
             onclick="selectPartner('${partner.id}')">
            <div class="item-name">${escapeHtml(partner.name)}</div>
            <div class="item-id">${escapeHtml(partner.email)}</div>
            ${partner.client_info && partner.client_info.length > 0 ? `
                <span class="assigned-count">${partner.client_info.length}件のクライアント</span>
            ` : ''}
        </div>
    `).join('');
}

// クライアントリストを描画
function renderClientsList(clients) {
    const container = document.getElementById('clients-container');
    
    if (clients.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>🔍 クライアントが登録されていません</p>
            </div>
        `;
        return;
    }

    container.innerHTML = clients.map(client => `
        <div class="list-item clients ${selectedClient?.id === client.id ? 'selected' : ''}" 
             onclick="selectClient('${client.id}')">
            <div class="item-name">${escapeHtml(client.name)} ${client.isClientManager ? '<span class="role-badge">（管理者）</span>' : ''}</div>
            <div class="item-id">${escapeHtml(client.email)}</div>
            ${client.partner_info && client.partner_info.length > 0 ? `
                <span class="assigned-count clients">${client.partner_info.length}件のパートナー</span>
            ` : ''}
        </div>
    `).join('');
}

// 詳細パネルが空のメッセージを表示
function displayEmptyDetailsMessage() {
    const container = document.getElementById('details-container');
    container.innerHTML = `
        <div class="panel-header">📋 詳細アサイン情報</div>
        <div class="panel-content">
            <div style="display: flex; align-items: center; justify-content: center; min-height: 400px;">
                <div style="text-align: center; color: #999;">
                    <p style="font-size: 16px; margin-bottom: 8px;">📌 左側のパートナー一覧もしくは右側のクライアント一覧から選択してください</p>
                </div>
            </div>
        </div>
    `;
}

// パートナーを選択
function selectPartner(partnerId) {
    const partner = partnersData.find(p => p.id === partnerId);
    if (!partner) return;

    selectedPartner = partner;
    renderPartnersList(partnersData);
    displayPartnerDetails(partner);
}

// クライアントを選択
function selectClient(clientId) {
    const client = clientsData.find(c => c.id === clientId);
    if (!client) return;

    selectedClient = client;
    renderClientsList(clientsData);
    displayClientDetails(client);
}

// パートナー詳細を表示
function displayPartnerDetails(partner) {
    const container = document.getElementById('details-container');
    
    const assignedClients = partner.client_info || [];

    let clientsHtml = '';
    if (assignedClients.length > 0) {
        clientsHtml = assignedClients.map(clientAssignment => {
            const client = clientsData.find(c => c.seqId === clientAssignment.assignedClient_seq);
            return `
                <div class="assigned-item">
                    <div>
                        <div class="assigned-item-name">${escapeHtml(client?.name || clientAssignment.assignedClient_seq)}</div>
                        <div class="assigned-item-date">
                            アサイン日時: ${new Date(clientAssignment.assignedAt).toLocaleString('ja-JP')}
                            ${clientAssignment.assignment_step ? `<br>ステップ: ${escapeHtml(clientAssignment.assignment_step)}` : ''}
                        </div>
                    </div>
                    <button class="remove-btn" onclick="removeClientAssignment('${partner.id}', '${clientAssignment.assignmentId}')">
                        削除
                    </button>
                </div>
            `;
        }).join('');
    } else {
        clientsHtml = '<p style="color: #999; text-align: center;">アサインされたクライアントはありません</p>';
    }

    container.innerHTML = `
        <div class="panel-header">📋 詳細アサイン情報</div>
        <div class="panel-content">
            <div class="details-header">
                <h3>👥 ${escapeHtml(partner.name)}</h3>
                <p>メール: ${escapeHtml(partner.email)}</p>
                <p>ID: ${escapeHtml(partner.id)}</p>
                <p>役割: パートナー</p>
            </div>

            <h4 style="margin: 16px 0 12px; color: #333;">担当クライアント (${assignedClients.length}件)</h4>
            <div class="assigned-list">
                ${clientsHtml}
            </div>

            <div class="action-buttons" style="margin-top: 16px;">
                <button class="btn btn-primary" onclick="openAssignClientModal('${partner.id}')">
                    + クライアントをアサイン
                </button>
            </div>
        </div>
    `;
}

// クライアント詳細を表示
function displayClientDetails(client) {
    const container = document.getElementById('details-container');
    
    const assignedPartners = client.partner_info || [];

    let partnerHtml = '';
    if (assignedPartners.length > 0) {
        partnerHtml = assignedPartners.map(partnerAssignment => {
            const partner = partnersData.find(p => p.id === partnerAssignment.assignedPartner_id);
            return `
                <div class="assigned-item">
                    <div>
                        <div class="assigned-item-name">${escapeHtml(partner?.name || partnerAssignment.assignedPartner_id)}</div>
                        <div class="assigned-item-date">
                            アサイン日時: ${new Date(partnerAssignment.assignedAt).toLocaleString('ja-JP')}
                            ${partnerAssignment.assignment_step ? `<br>ステップ: ${escapeHtml(partnerAssignment.assignment_step)}` : ''}
                        </div>
                    </div>
                    <button class="remove-btn" onclick="removePartnerAssignment('${client.id}', '${partnerAssignment.assignmentId}')">
                        削除
                    </button>
                </div>
            `;
        }).join('');
    } else {
        partnerHtml = '<p style="color: #999; text-align: center;">アサインされたパートナーはありません</p>';
    }

    container.innerHTML = `
        <div class="panel-header">📋 詳細アサイン情報</div>
        <div class="panel-content">
            <div class="details-header">
                <h3>👤 ${escapeHtml(client.name)}</h3>
                <p>メール: ${escapeHtml(client.email)}</p>
                <p>ID: ${escapeHtml(client.id)}</p>
                <p>役割: ${client.userSettings?.role?.clientManager === true ? 'クライアント管理者' : 'クライアント'}</p>
            </div>

            <h4 style="margin: 16px 0 12px; color: #333;">担当パートナー (${assignedPartners.length}件)</h4>
            <div class="assigned-list">
                ${partnerHtml}
            </div>

            <div class="action-buttons" style="margin-top: 16px;">
                <button class="btn btn-primary" onclick="openAssignPartnerModal('${client.id}')">
                    + パートナーをアサイン
                </button>
            </div>
        </div>
    `;
}

// クライアントアサインモーダルを開く
function openAssignClientModal(partnerId) {
    if (!selectedPartner || selectedPartner.id !== partnerId) {
        showErrorMessage('パートナーが選択されていません');
        return;
    }

    // まだアサインされていないクライアント一覧を取得
    const assignedClientIds = (selectedPartner.client_info || []).map(c => c.assignedClient_seq);
    const availableClients = clientsData.filter(c => !assignedClientIds.includes(c.seqId));

    const selectElement = document.getElementById('select-client');
    selectElement.innerHTML = '<option value="">-- 選択してください --</option>' + 
        availableClients.map(client => `
            <option value="${client.id}|${client.seqId}|${escapeHtml(client.name)}">
                ${escapeHtml(client.name)} ${client.isClientManager ? '（管理者）' : ''} (${escapeHtml(client.email)})
            </option>
        `).join('');

    document.getElementById('assignment-step').value = '';
    document.getElementById('assign-client-modal').classList.add('active');
}

// クライアントアサイン確認
async function confirmAssignClient() {
    const selectValue = document.getElementById('select-client').value;
    if (!selectValue) {
        showErrorMessage('クライアントを選択してください');
        return;
    }

    const [clientId, clientSeqId, clientName] = selectValue.split('|');
    const assignmentStep = document.getElementById('assignment-step').value;

    try {
        const now = new Date().toISOString();
        const assignmentId = generateAssignmentId(clientSeqId, selectedPartner.id);

        const newAssignment = {
            assignedAt: now,
            assignedClient_seq: clientSeqId,
            assignedClientId: clientId,
            assignmentId: assignmentId,
            assignment_step: assignmentStep || '',
            enabled: true
        };

        const newPartnerAssignment = {
            assignedAt: now,
            assignedPartner_id: selectedPartner.id,
            assignmentId: assignmentId,
            assignment_step: assignmentStep || '',
            enabled: true
        };

        // クライアントのメールアドレスを取得
        const clientRecord = clientsData.find(c => c.id === clientId);
        const clientEmail = clientRecord?.email || '';

        // 両方を更新
        await Promise.all([
            updateDoc(doc(db, 'allowed_users', selectedPartner.id), {
                client_info: arrayUnion(newAssignment)
            }),
            updateDoc(doc(db, 'allowed_users', clientId), {
                partner_info: arrayUnion(newPartnerAssignment)
            })
        ]);

        closeAssignClientModal();
        showSuccessMessage(`${clientName} をアサインしました`);
        
        // リロード
        await loadPartnersAndClients();
        selectPartner(selectedPartner.id);

    } catch (error) {
        console.error('アサインエラー:', error);
        showErrorMessage('アサインに失敗しました: ' + error.message);
    }
}

// パートナーアサインモーダルを開く
function openAssignPartnerModal(clientId) {
    if (!selectedClient || selectedClient.id !== clientId) {
        showErrorMessage('クライアントが選択されていません');
        return;
    }

    // まだアサインされていないパートナー一覧を取得
    const assignedPartnerIds = (selectedClient.partner_info || []).map(s => s.assignedPartner_id);
    const availablePartners = partnersData.filter(p => !assignedPartnerIds.includes(p.id));

    const selectElement = document.getElementById('select-partner');
    selectElement.innerHTML = '<option value="">-- 選択してください --</option>' + 
        availablePartners.map(partner => `
            <option value="${partner.id}|${escapeHtml(partner.name)}">
                ${escapeHtml(partner.name)} (${escapeHtml(partner.email)})
            </option>
        `).join('');

    document.getElementById('assignment-step-partner').value = '';
    document.getElementById('assign-partner-modal').classList.add('active');
}

// パートナーアサイン確認
async function confirmAssignPartner() {
    const selectValue = document.getElementById('select-partner').value;
    if (!selectValue) {
        showErrorMessage('パートナーを選択してください');
        return;
    }

    const [partnerId, partnerName] = selectValue.split('|');
    const assignmentStep = document.getElementById('assignment-step-partner').value;

    try {
        const now = new Date().toISOString();
        const assignmentId = generateAssignmentId(selectedClient.seqId, partnerId);

        const newPartnerAssignment = {
            assignedAt: now,
            assignedPartner_id: partnerId,
            assignmentId: assignmentId,
            assignment_step: assignmentStep || '',
            enabled: true
        };

        const newClientAssignment = {
            assignedAt: now,
            assignedClient_seq: selectedClient.seqId,
            assignmentId: assignmentId,
            assignment_step: assignmentStep || '',
            enabled: true
        };

            // パートナーのメールアドレスを取得
            const partnerRecord = partnersData.find(p => p.id === partnerId);
            const partnerEmail = partnerRecord?.email || '';

            // 両方を更新
            await Promise.all([
                updateDoc(doc(db, 'allowed_users', selectedClient.id), {
                    partner_info: arrayUnion(newPartnerAssignment)
                }),
                updateDoc(doc(db, 'allowed_users', partnerId), {
                    client_info: arrayUnion(newClientAssignment)
                })
            ]);

            closeAssignPartnerModal();
            showSuccessMessage(`${partnerName} をアサインしました`);
            
            // リロード
            await loadPartnersAndClients();
            selectClient(selectedClient.id);

        } catch (error) {
            console.error('アサインエラー:', error);
            showErrorMessage('アサインに失敗しました: ' + error.message);
        }
    }

// クライアントアサインを削除
async function removeClientAssignment(partnerId, assignmentId) {
    if (!confirm('このアサインを削除しますか？')) return;

    try {
        const partner = partnersData.find(p => p.id === partnerId);
        const assignment = (partner.client_info || []).find(a => a.assignmentId === assignmentId);

        if (!assignment) {
            showErrorMessage('アサインメントが見つかりません');
            return;
        }

        // パートナーのclient_infoから削除
        await updateDoc(doc(db, 'allowed_users', partnerId), {
            client_info: arrayRemove(assignment)
        });

        // クライアントのpartner_infoから削除
        const client = clientsData.find(c => c.seqId === assignment.assignedClient_seq);
        const clientId = client ? client.id : assignment.assignedClientId;
        
        const updatePromises = [];
        
        if (client) {
            const clientAssignment = (client.partner_info || []).find(a => a.assignmentId === assignmentId);
            updatePromises.push(
                updateDoc(doc(db, 'allowed_users', client.id), {
                    partner_info: arrayRemove(clientAssignment)
                })
            );
        }

        // sent_shares からも削除（存在しない場合もある）
        updatePromises.push(
            deleteDoc(doc(db, 'allowed_users', partnerId, 'sent_shares', clientId))
                .catch(err => {
                    // ドキュメントが存在しない場合は無視
                    if (err.code !== 'not-found') {
                        throw err;
                    }
                })
        );

        await Promise.all(updatePromises);

        showSuccessMessage('アサインを削除しました');
        await loadPartnersAndClients();
        selectPartner(partnerId);

    } catch (error) {
        console.error('削除エラー:', error);
        showErrorMessage('削除に失敗しました: ' + error.message);
    }
}

// パートナーアサインを削除
async function removePartnerAssignment(clientId, assignmentId) {
    if (!confirm('このアサインを削除しますか？')) return;

    try {
        const client = clientsData.find(c => c.id === clientId);
        const assignment = (client.partner_info || []).find(a => a.assignmentId === assignmentId);

        if (!assignment) {
            showErrorMessage('アサインメントが見つかりません');
            return;
        }

        // クライアントのpartner_infoから削除
        await updateDoc(doc(db, 'allowed_users', clientId), {
            partner_info: arrayRemove(assignment)
        });

        // パートナーのclient_infoから削除
        const partner = partnersData.find(p => p.id === assignment.assignedPartner_id);
        
        const updatePromises = [];
        
        if (partner) {
            const partnerAssignment = (partner.client_info || []).find(a => a.assignmentId === assignmentId);
            updatePromises.push(
                updateDoc(doc(db, 'allowed_users', partner.id), {
                    client_info: arrayRemove(partnerAssignment)
                })
            );
            
            // sent_shares からも削除（存在しない場合もある）
            updatePromises.push(
                deleteDoc(doc(db, 'allowed_users', partner.id, 'sent_shares', clientId))
                    .catch(err => {
                        // ドキュメントが存在しない場合は無視
                        if (err.code !== 'not-found') {
                            throw err;
                        }
                    })
            );
        }

        await Promise.all(updatePromises);

        showSuccessMessage('アサインを削除しました');
        await loadPartnersAndClients();
        selectClient(clientId);

    } catch (error) {
        console.error('削除エラー:', error);
        showErrorMessage('削除に失敗しました: ' + error.message);
    }
}

// アサインIDを生成
function generateAssignmentId(clientSeqId, partnerId) {
    const now = new Date();
    const date = now.getFullYear().toString() + 
                String(now.getMonth() + 1).padStart(2, '0') + 
                String(now.getDate()).padStart(2, '0');
    const timestamp = Date.now() % 1000;
    return `assignment_${date}_${clientSeqId}_${partnerId}_${timestamp}`;
}

// モーダルを閉じる
function closeAssignClientModal() {
    document.getElementById('assign-client-modal').classList.remove('active');
}

function closeAssignPartnerModal() {
    document.getElementById('assign-partner-modal').classList.remove('active');
}

// イベントリスナーを設定
function setupEventListeners() {
    // 検索機能
    const partnerSearch = document.getElementById('partner-search');
    if (partnerSearch) {
        partnerSearch.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = partnersData.filter(p => 
                p.name.toLowerCase().includes(query) || 
                p.email.toLowerCase().includes(query)
            );
            renderPartnersList(filtered);
        });
    }

    const clientSearch = document.getElementById('client-search');
    if (clientSearch) {
        clientSearch.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = clientsData.filter(c => 
                c.name.toLowerCase().includes(query) || 
                c.email.toLowerCase().includes(query)
            );
            renderClientsList(filtered);
        });
    }

    // Escキーでモーダルを閉じる
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAssignClientModal();
            closeAssignPartnerModal();
        }
    });

    // モーダルの背景クリックで閉じる
    const assignClientModal = document.getElementById('assign-client-modal');
    if (assignClientModal) {
        assignClientModal.addEventListener('click', (e) => {
            if (e.target.id === 'assign-client-modal') {
                closeAssignClientModal();
            }
        });
    }

    const assignPartnerModal = document.getElementById('assign-partner-modal');
    if (assignPartnerModal) {
        assignPartnerModal.addEventListener('click', (e) => {
            if (e.target.id === 'assign-partner-modal') {
                closeAssignPartnerModal();
            }
        });
    }
}

// メッセージ表示ユーティリティ
function showSuccessMessage(message) {
    const container = document.getElementById('success-message-container');
    container.innerHTML = `<div class="success-message">${escapeHtml(message)}</div>`;
    setTimeout(() => {
        container.innerHTML = '';
    }, 5000);
}

function showErrorMessage(message) {
    const container = document.getElementById('error-message-container');
    container.innerHTML = `<div class="error-message">${escapeHtml(message)}</div>`;
    setTimeout(() => {
        container.innerHTML = '';
    }, 5000);
}

// HTML エスケープ
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// グローバル関数を公開（HTML onclick属性から呼び出せるようにする）
window.selectPartner = selectPartner;
window.selectClient = selectClient;
window.openAssignClientModal = openAssignClientModal;
window.openAssignPartnerModal = openAssignPartnerModal;
window.confirmAssignClient = confirmAssignClient;
window.confirmAssignPartner = confirmAssignPartner;
window.removeClientAssignment = removeClientAssignment;
window.removePartnerAssignment = removePartnerAssignment;
window.closeAssignClientModal = closeAssignClientModal;
window.closeAssignPartnerModal = closeAssignPartnerModal;

// 管理者リンクを表示
function showAdminLinks() {
  const matchingLink = document.getElementById('admin-matching-link');
  const approvalsLink = document.getElementById('admin-approvals-link');
  
  if (matchingLink) {
    matchingLink.style.display = '';
  }
  if (approvalsLink) {
    approvalsLink.style.display = '';
  }
}

// ページ読み込み時に初期化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
