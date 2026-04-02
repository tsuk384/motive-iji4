// 編集モーダル表示関数（自分FTA用）
// @param isSharedView - true の場合、共有相手からの閲覧として、プライベート情報を隠す
export async function showEditModal(data, onSave, isPrivateMode = false, onDelete = null, isSharedView = false) {
  let modal = document.getElementById('editModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'editModal';
    modal.className = 'edit-modal-bg';
    // fetch HTML template
    const res = await fetch('./ui/edit-modal.html');
    const html = await res.text();
    modal.innerHTML = html;
    document.body.appendChild(modal);
    // DOM描画を十分に待つ
    await Promise.resolve();
    await Promise.resolve();
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  // 値セット
  document.getElementById('editId').textContent = data.id || "";
  const titleInput = document.getElementById('editTitle');
  titleInput.value = data.title;
  
  // プライベートモード時のデフォルト設定
  let isPasswordMode = false;
  if (isPrivateMode && data.isPrivate) {
    isPasswordMode = true;
  }
  
  document.getElementById('editType').value = data.type;
  document.getElementById('editType').style.display = 'none';
  document.getElementById('editColor').value = data.color;
  document.getElementById('editColor').style.display = 'none';
  document.getElementById('editTracker').checked = Boolean(data.trackerFlag);
  document.getElementById('editPrivate').checked = Boolean(data.isPrivate);
  document.getElementById('editParentId').value = data.parentId || "";

  // 文字数カウント
  const charCount = document.getElementById('charCount');
  const updateCharCount = () => {
    const count = titleInput.value.length;
    charCount.textContent = count;
    charCount.style.color = count >= 30 ? '#e74c3c' : '#7f8c8d';
  };
  updateCharCount();

  titleInput.addEventListener('input', updateCharCount);
  
  // 表示/非表示切り替えボタンの処理
  const toggleBtn = document.getElementById('toggleTitleVisibility');
  const editPrivateCheckbox = document.getElementById('editPrivate');
  const editPrivateRow = editPrivateCheckbox ? editPrivateCheckbox.closest('.edit-modal-row') : null;
  
  // 共有相手表示の場合、プライベート関連のUIを隠す
  if (isSharedView) {
    if (toggleBtn) toggleBtn.style.display = 'none';
    if (editPrivateRow) editPrivateRow.style.display = 'none';
  }
  
  // プライベート項目の表示/非表示に応じてボタンを表示/非表示
  const updateToggleButtonVisibility = () => {
    if (editPrivateCheckbox && editPrivateCheckbox.checked) {
      // プライベートがチェック時：ボタン表示、デフォルト非表示
      if (toggleBtn) toggleBtn.style.display = isSharedView ? 'none' : 'block';
      isPasswordMode = true;
      titleInput.type = 'password';
      if (toggleBtn) toggleBtn.style.opacity = '0.5';
    } else {
      // プライベート未チェック時：ボタン非表示、テキスト表示
      if (toggleBtn) toggleBtn.style.display = 'none';
      isPasswordMode = false;
      titleInput.type = 'text';
    }
  };
  
  if (toggleBtn && !isSharedView) {
    toggleBtn.onclick = (e) => {
      e.preventDefault();
      isPasswordMode = !isPasswordMode;
      if (isPasswordMode) {
        titleInput.type = 'password';
        toggleBtn.style.opacity = '0.5';
      } else {
        titleInput.type = 'text';
        toggleBtn.style.opacity = '1';
      }
    };
  }
  
  // プライベートチェックボックスの変更を監視
  if (editPrivateCheckbox && !isSharedView) {
    editPrivateCheckbox.addEventListener('change', updateToggleButtonVisibility);
  }
  
  // 初期状態を設定
  updateToggleButtonVisibility();
  
  modal.style.display = 'flex';
  
  // 古いイベントリスナーを削除して新しく設定
  const saveBtn = document.getElementById('editSaveBtn');
  const cancelBtn = document.getElementById('editCancelBtn');
  const deleteBtn = document.getElementById('editDeleteBtn');
  
  const newSaveBtn = saveBtn.cloneNode(true);
  const newCancelBtn = cancelBtn.cloneNode(true);
  const newDeleteBtn = deleteBtn ? deleteBtn.cloneNode(true) : null;
  
  saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
  cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);
  if (deleteBtn && newDeleteBtn) {
    deleteBtn.parentNode.replaceChild(newDeleteBtn, deleteBtn);
  }
  
  // If onSave is null, disable save button (read-only mode)
  if (onSave === null) {
    document.getElementById('editSaveBtn').disabled = true;
    document.getElementById('editSaveBtn').style.opacity = '0.5';
    document.getElementById('editSaveBtn').style.cursor = 'not-allowed';
    document.getElementById('editTitle').readOnly = true;
    document.getElementById('editTracker').disabled = true;
    document.getElementById('editPrivate').disabled = true;
  }
  
  document.getElementById('editSaveBtn').onclick = () => {
    if (onSave === null) {
      console.log('読み取り専用モード - 保存できません');
      return;
    }
    console.log('保存ボタンクリック - onSave実行開始');
    modal.style.display = 'none';
    // aggregationTypeは習慣トラッカーの場合は必ず'symbols'、それ以外は空文字
    const trackerFlag = document.getElementById('editTracker').checked;
    const aggregationType = trackerFlag ? 'symbols' : '';
    const savedData = {
      id: data.id,
      title: document.getElementById('editTitle').value,
      type: document.getElementById('editType').value,
      color: document.getElementById('editColor').value,
      trackerFlag,
      aggregationType,
      parentId: document.getElementById('editParentId').value,
      isPrivate: document.getElementById('editPrivate').checked,
    };
    // trackerFlagがtrueの場合、デフォルトシンボルを設定
    if (trackerFlag) {
      savedData.symbols = ['〇', '△', '×'];
    }
    console.log('保存データ:', savedData);
    onSave(savedData);
    console.log('onSave実行完了');
  };
  document.getElementById('editCancelBtn').onclick = () => {
    console.log('キャンセルボタンクリック');
    modal.style.display = 'none';
  };
  
  const editDeleteBtn = document.getElementById('editDeleteBtn');
  if (editDeleteBtn) {
    // If onSave is null, disable delete button (read-only mode)
    if (onSave === null) {
      editDeleteBtn.disabled = true;
      editDeleteBtn.style.opacity = '0.5';
      editDeleteBtn.style.cursor = 'not-allowed';
    }
    editDeleteBtn.onclick = () => {
      if (onSave === null) {
        console.log('読み取り専用モード - 削除できません');
        return;
      }
      console.log('削除ボタンクリック');
      if (onDelete) {
        const confirmed = confirm(`この項目 "${data.title}" を削除してもよろしいですか？`);
        if (confirmed) {
          modal.style.display = 'none';
          onDelete(data.id);
        }
      }
    };
  }
}
