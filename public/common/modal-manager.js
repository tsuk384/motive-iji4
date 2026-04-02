/**
 * modal-manager.js - 共通モーダル管理システム
 * マンダラの編集モーダルとその他のモーダル機能を統一管理
 */

// テンプレートの読み込みフラグ
let templatesLoaded = false;

/**
 * テンプレートを読み込む
 */
async function loadTemplates() {
  if (templatesLoaded) return;
  
  try {
    // 共通編集モーダルテンプレート
    const editModalResponse = await fetch('/common/edit-modal-template.html');
    const editModalHtml = await editModalResponse.text();
    const tempDiv1 = document.createElement('div');
    tempDiv1.innerHTML = editModalHtml;
    document.body.appendChild(tempDiv1.firstElementChild);
    
    // 習慣作成モーダルテンプレート
    const habitModalResponse = await fetch('/common/habit-create-modal-template.html');
    const habitModalHtml = await habitModalResponse.text();
    const tempDiv2 = document.createElement('div');
    tempDiv2.innerHTML = habitModalHtml;
    document.body.appendChild(tempDiv2.firstElementChild);
    
    templatesLoaded = true;
  } catch (error) {
    console.error('テンプレート読み込みエラー:', error);
  }
}

/**
 * 汎用編集モーダルを表示（習慣項目・マンダラ項目の作成/編集用）
 * @param {Object} config - モーダル設定
 * @param {string} config.mode - 'edit' | 'create'
 * @param {Object} config.data - 編集対象のデータ
 * @param {Function} config.onSave - 保存時のコールバック
 * @param {string} config.title - モーダルのタイトル
 * @param {boolean} config.showParentId - 親IDフィールドを表示するか
 */
export async function showEditModal(config) {
  const { mode = 'edit', data = {}, onSave, title = '項目編集', showParentId = true } = config;
  
  await loadTemplates();
  
  let modal = document.getElementById('commonEditModal');
  if (!modal) {
    // テンプレートが読み込まれたが、まだDOMに存在しない場合（エラー時）
    return;
  }
  
  // モーダルのタイトル更新
  document.getElementById('modalTitle').textContent = title;
  
  // IDフィールドの表示制御
  const idSection = document.getElementById('idSection');
  if (mode === 'edit' && data.id) {
    idSection.style.display = 'block';
    document.getElementById('editId').textContent = data.id;
  } else {
    idSection.style.display = 'none';
  }
  
  // 親IDフィールドの表示制御
  const parentIdSection = document.getElementById('parentIdSection');
  parentIdSection.style.display = showParentId ? 'block' : 'none';
  
  // 値の設定
  document.getElementById('editTitle').value = data.title || '';
  document.getElementById('editType').value = data.type || '小項目';
  document.getElementById('editColor').value = data.color || '#3498db';
  document.getElementById('editTracker').checked = Boolean(data.trackerFlag);
  document.getElementById('editPrivate').checked = Boolean(data.isPrivate);
  document.getElementById('aggregationTypeSelect').value = data.aggregationType || '';
  document.getElementById('editParentId').value = data.parentId || '';
  
  // 文字数カウント
  const titleInput = document.getElementById('editTitle');
  const charCount = document.getElementById('charCount');
  const updateCharCount = () => {
    const count = titleInput.value.length;
    charCount.textContent = count;
    charCount.style.color = count >= 30 ? '#e74c3c' : '#7f8c8d';
  };
  updateCharCount();
  titleInput.addEventListener('input', updateCharCount);
  
  // 習慣トラッカー対象の切り替え
  const timingSection = document.getElementById('checkinTimingSection');
  const trackerCheckbox = document.getElementById('editTracker');
  const toggleTimingSection = () => {
    if (trackerCheckbox.checked) {
      timingSection.style.display = 'block';
    } else {
      timingSection.style.display = 'none';
    }
  };
  trackerCheckbox.removeEventListener('change', toggleTimingSection);
  trackerCheckbox.addEventListener('change', toggleTimingSection);
  toggleTimingSection();
  
  // チェックインタイミングの初期値
  const checkinTiming = data.checkinTiming || [];
  document.getElementById('timingMorning').checked = checkinTiming.includes('morning');
  document.getElementById('timingEvening').checked = checkinTiming.includes('evening');
  document.getElementById('timingNight').checked = checkinTiming.includes('night');
  
  // 保存ボタン
  document.getElementById('editSaveBtn').onclick = () => {
    const formattedCheckinTiming = [];
    if (document.getElementById('timingMorning').checked) formattedCheckinTiming.push('morning');
    if (document.getElementById('timingEvening').checked) formattedCheckinTiming.push('evening');
    if (document.getElementById('timingNight').checked) formattedCheckinTiming.push('night');
    
    modal.style.display = 'none';
    onSave({
      id: data.id,
      title: document.getElementById('editTitle').value,
      type: document.getElementById('editType').value,
      color: document.getElementById('editColor').value,
      trackerFlag: document.getElementById('editTracker').checked,
      aggregationType: document.getElementById('aggregationTypeSelect').value || '',
      parentId: document.getElementById('editParentId').value,
      isPrivate: document.getElementById('editPrivate').checked,
      checkinTiming: formattedCheckinTiming
    });
  };
  
  // キャンセルボタン
  document.getElementById('editCancelBtn').onclick = () => {
    modal.style.display = 'none';
  };
  
  // 背景クリックで閉じる
  modal.onclick = (e) => {
    if (e.target === modal) {
      modal.style.display = 'none';
    }
  };
  
  modal.style.display = 'flex';
}

/**
 * モーダルを閉じる
 */
export function closeEditModal() {
  const modal = document.getElementById('commonEditModal');
  if (modal) {
    modal.style.display = 'none';
  }
}

/**
 * モーダルの特定フィールドを表示/非表示に制御
 * @param {string} fieldName - フィールド名（'type', 'color', 'aggregation', 'parentId'）
 * @param {boolean} visible - 表示するか
 */
export function setModalFieldVisibility(fieldName, visible) {
  const sectionMap = {
    'type': 'typeSection',
    'color': 'colorSection',
    'aggregation': 'aggregationSection',
    'parentId': 'parentIdSection'
  };
  
  const sectionId = sectionMap[fieldName];
  if (sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
      section.style.display = visible ? 'block' : 'none';
    }
  }
}

/**
 * 習慣項目新規登録モーダルを表示
 * @param {Object} config - モーダル設定
 * @param {Array} config.mandalaOptions - 選択可能なマンダラ項目
 * @param {Function} config.onSave - 保存時のコールバック
 */
export async function showHabitCreateModal(config) {
  const { mandalaOptions = [], preselectedMandala = null, onSave, editMode = false, habitId = null, existingData = {} } = config;

  await loadTemplates();

  // モーダルタイトルとボタンテキストを設定
  const modalTitle = editMode ? '✏️ 習慣項目を編集' : '📝 新しい習慣項目を作成';
  const saveButtonText = editMode ? '💾 更新' : '💾 作成';

  let modal = document.getElementById('habitCreateModal');
  if (!modal) {
    // テンプレートが読み込まれたが、まだDOMに存在しない場合（エラー時）
    return;
  } else {
    // モーダルが既に存在する場合、タイトルとボタンテキストを更新
    document.getElementById('habitModalTitle').textContent = modalTitle;
    document.getElementById('habitCreateSaveBtn').textContent = saveButtonText;
  }
  
  // マンダラ項目のチェックボックスを生成
  const mandalaCheckboxesDiv = document.getElementById('mandalaCheckboxes');
  mandalaCheckboxesDiv.innerHTML = '';
  
  if (mandalaOptions.length === 0) {
    mandalaCheckboxesDiv.innerHTML = '<p style="color: #7f8c8d; font-size: 0.9rem;">関連付け可能なマンダラ項目がありません</p>';
  } else {
    mandalaOptions.forEach(option => {
      const label = document.createElement('label');
      label.style.display = 'flex';
      label.style.alignItems = 'center';
      label.style.gap = '0.5rem';
      label.style.cursor = 'pointer';
      label.style.padding = '0.5rem';
      label.style.marginBottom = '0.5rem';
      label.style.borderRadius = '4px';
      label.style.transition = 'background-color 0.2s';
      
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = option.id;
      checkbox.dataset.name = option.name;
      checkbox.style.transform = 'scale(1.1)';
      
      // 編集モードで既存データがある場合、または preselectedMandala が指定されている場合、チェックを入れる
      if (editMode && existingData.mandalaItems && existingData.mandalaItems.some(item => item.id === option.id)) {
        checkbox.checked = true;
      } else if (preselectedMandala && option.id === preselectedMandala) {
        checkbox.checked = true;
      }
      
      label.addEventListener('mouseenter', () => label.style.backgroundColor = '#f0f0f0');
      label.addEventListener('mouseleave', () => label.style.backgroundColor = 'transparent');
      
      const span = document.createElement('span');
      span.textContent = `${option.name}`;
      span.style.fontSize = '0.95rem';
      
      label.appendChild(checkbox);
      label.appendChild(span);
      mandalaCheckboxesDiv.appendChild(label);
    });
  }
  
  // ログ種類のラジオボタン変更時のイベント
  const logTypeRadios = document.querySelectorAll('input[name="logType"]');
  const showLogTypeOptions = () => {
    const selectedType = document.querySelector('input[name="logType"]:checked').value;
    document.getElementById('integerUnitSection').style.display = selectedType === 'integer' ? 'block' : 'none';
    document.getElementById('decimalUnitSection').style.display = selectedType === 'decimal' ? 'block' : 'none';
    document.getElementById('choicesSection').style.display = selectedType === 'choices' ? 'block' : 'none';
  };
  
  logTypeRadios.forEach(radio => {
    radio.removeEventListener('change', showLogTypeOptions);
    radio.addEventListener('change', showLogTypeOptions);
  });
  
  // 整数の単位セレクト処理
  const integerUnitSelect = document.getElementById('integerUnitSelect');
  const integerUnitCustom = document.getElementById('integerUnitCustom');
  integerUnitSelect.addEventListener('change', () => {
    integerUnitCustom.style.display = integerUnitSelect.value === 'custom' ? 'block' : 'none';
  });
  
  // 小数の単位セレクト処理
  const decimalUnitSelect = document.getElementById('decimalUnitSelect');
  const decimalUnitCustom = document.getElementById('decimalUnitCustom');
  decimalUnitSelect.addEventListener('change', () => {
    decimalUnitCustom.style.display = decimalUnitSelect.value === 'custom' ? 'block' : 'none';
  });
  
  // 選択肢フィールドの初期化関数
  const initializeChoiceFields = () => {
    const container = document.getElementById('choicesContainer');
    container.innerHTML = '';
    
    // 初期2つの空フィールドを追加
    for (let i = 0; i < 2; i++) {
      addChoiceField(container);
    }
  };
  
  // 選択肢フィールドを追加する関数
  const addChoiceField = (container) => {
    const fieldDiv = document.createElement('div');
    fieldDiv.className = 'choice-field';
    fieldDiv.style.display = 'flex';
    fieldDiv.style.gap = '0.5rem';
    fieldDiv.style.alignItems = 'center';
    
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'choice-input';
    input.placeholder = '選択肢を入力';
    input.maxLength = '20';
    input.style.flex = '1';
    input.style.padding = '0.5rem';
    input.style.border = '1px solid #bdc3c7';
    input.style.borderRadius = '4px';
    input.style.fontSize = '0.9rem';
    input.style.boxSizing = 'border-box';
    
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.textContent = '✕';
    deleteBtn.style.background = '#e74c3c';
    deleteBtn.style.color = 'white';
    deleteBtn.style.border = 'none';
    deleteBtn.style.padding = '0.4rem 0.8rem';
    deleteBtn.style.borderRadius = '4px';
    deleteBtn.style.cursor = 'pointer';
    deleteBtn.style.fontSize = '0.9rem';
    deleteBtn.style.fontWeight = '600';
    
    deleteBtn.addEventListener('click', () => {
      fieldDiv.remove();
    });
    
    fieldDiv.appendChild(input);
    fieldDiv.appendChild(deleteBtn);
    container.appendChild(fieldDiv);
  };
  
  // 選択肢を追加ボタンのイベント
  document.getElementById('addChoiceBtn').addEventListener('click', () => {
    const container = document.getElementById('choicesContainer');
    addChoiceField(container);
  });
  
  // 選択肢セクションが表示される時に初期化
  const showLogTypeOptionsWithChoices = () => {
    const selectedType = document.querySelector('input[name="logType"]:checked').value;
    document.getElementById('integerUnitSection').style.display = selectedType === 'integer' ? 'block' : 'none';
    document.getElementById('decimalUnitSection').style.display = selectedType === 'decimal' ? 'block' : 'none';
    if (selectedType === 'choices' && document.getElementById('choicesContainer').children.length === 0) {
      document.getElementById('choicesSection').style.display = 'block';
      initializeChoiceFields();
    } else {
      document.getElementById('choicesSection').style.display = selectedType === 'choices' ? 'block' : 'none';
    }
  };
  
  // ラジオボタンのイベントを更新
  logTypeRadios.forEach(radio => {
    radio.removeEventListener('change', showLogTypeOptionsWithChoices);
    radio.addEventListener('change', showLogTypeOptionsWithChoices);
  });
  
  // 初期化
  showLogTypeOptionsWithChoices();
  
  // 習慣名の要素を取得（編集モード初期化で使用するため先に取得）
  const habitNameInput = document.getElementById('habitName');
  const habitCharCount = document.getElementById('habitCharCount');
  
  // 編集モードの場合、既存データでフォームを初期化
  if (editMode && existingData) {
    // 習慣名を設定
    if (existingData.title) {
      habitNameInput.value = existingData.title;
    }
    
    // ログタイプを設定
    if (existingData.logConfig && existingData.logConfig.type) {
      const logTypeRadio = document.querySelector(`input[name="logType"][value="${existingData.logConfig.type}"]`);
      if (logTypeRadio) {
        logTypeRadio.checked = true;
        showLogTypeOptionsWithChoices(); // UI更新
        
        // 単位を設定（整数・小数の場合）
        if (existingData.logConfig.type === 'integer' && existingData.logConfig.unit) {
          const integerUnitSelect = document.getElementById('integerUnitSelect');
          const integerUnitCustom = document.getElementById('integerUnitCustom');
          const presetValues = ['回', '個', '分', '秒', 'cm', 'mm', '回数'];
          
          if (presetValues.includes(existingData.logConfig.unit)) {
            integerUnitSelect.value = existingData.logConfig.unit;
          } else {
            integerUnitSelect.value = 'custom';
            integerUnitCustom.style.display = 'block';
            integerUnitCustom.value = existingData.logConfig.unit;
          }
        } else if (existingData.logConfig.type === 'decimal' && existingData.logConfig.unit) {
          const decimalUnitSelect = document.getElementById('decimalUnitSelect');
          const decimalUnitCustom = document.getElementById('decimalUnitCustom');
          const presetValues = ['kg', 'g', 'km', 'm', 'l', 'ml', '%'];
          
          if (presetValues.includes(existingData.logConfig.unit)) {
            decimalUnitSelect.value = existingData.logConfig.unit;
          } else {
            decimalUnitSelect.value = 'custom';
            decimalUnitCustom.style.display = 'block';
            decimalUnitCustom.value = existingData.logConfig.unit;
          }
        } else if (existingData.logConfig.type === 'choices' && existingData.logConfig.choices) {
          // 選択肢を設定
          const choicesContainer = document.getElementById('choicesContainer');
          choicesContainer.innerHTML = '';
          existingData.logConfig.choices.forEach(choice => {
            addChoiceField(choicesContainer);
            const inputs = choicesContainer.querySelectorAll('.choice-input');
            inputs[inputs.length - 1].value = choice;
          });
        }
      }
    }
  }
  
  // 習慣名の文字数カウント
  const updateHabitCharCount = () => {
    const count = habitNameInput.value.length;
    habitCharCount.textContent = count;
    habitCharCount.style.color = count >= 30 ? '#e74c3c' : '#7f8c8d';
  };
  updateHabitCharCount();
  habitNameInput.removeEventListener('input', updateHabitCharCount);
  habitNameInput.addEventListener('input', updateHabitCharCount);
  
  // 保存ボタン
  document.getElementById('habitCreateSaveBtn').onclick = () => {
    const habitName = document.getElementById('habitName').value.trim();
    
    if (!habitName) {
      alert('習慣名を入力してください');
      return;
    }
    
    // 選択されたマンダラ項目を収集
    const selectedMandalaItems = Array.from(
      document.querySelectorAll('#mandalaCheckboxes input[type="checkbox"]:checked')
    ).map(checkbox => ({
      id: checkbox.value,
      name: checkbox.dataset.name
    }));
    
    // ログ種類の設定
    const logType = document.querySelector('input[name="logType"]:checked').value;
    const logConfig = { type: logType };
    
    if (logType === 'integer') {
      const integerUnitSelect = document.getElementById('integerUnitSelect');
      if (integerUnitSelect.value === 'custom') {
        logConfig.unit = document.getElementById('integerUnitCustom').value.trim();
      } else {
        logConfig.unit = integerUnitSelect.value.trim();
      }
      if (!logConfig.unit) {
        alert('整数の単位を選択してください');
        return;
      }
    } else if (logType === 'decimal') {
      const decimalUnitSelect = document.getElementById('decimalUnitSelect');
      if (decimalUnitSelect.value === 'custom') {
        logConfig.unit = document.getElementById('decimalUnitCustom').value.trim();
      } else {
        logConfig.unit = decimalUnitSelect.value.trim();
      }
      if (!logConfig.unit) {
        alert('小数の単位を選択してください');
        return;
      }
    } else if (logType === 'choices') {
      const choiceInputs = Array.from(document.querySelectorAll('.choice-input'));
      const choices = choiceInputs
        .map(input => input.value.trim())
        .filter(value => value.length > 0);
      
      if (choices.length === 0) {
        alert('選択肢を最低1つは入力してください');
        return;
      }
      logConfig.choices = choices;
    }
    
    // チェックインタイミング
    const checkinTiming = [];
    if (document.getElementById('timingMorning').checked) checkinTiming.push('morning');
    if (document.getElementById('timingEvening').checked) checkinTiming.push('evening');
    if (document.getElementById('timingNight').checked) checkinTiming.push('night');
    
    modal.style.display = 'none';
    
    onSave({
      title: habitName,
      mandalaItems: selectedMandalaItems,
      logConfig: logConfig,
      checkinTiming: checkinTiming
    });
  };
  
  // キャンセルボタン
  document.getElementById('habitCreateCancelBtn').onclick = () => {
    modal.style.display = 'none';
  };
  
  // 背景クリックで閉じる
  modal.onclick = (e) => {
    if (e.target === modal) {
      modal.style.display = 'none';
    }
  };
  
  modal.style.display = 'flex';
}

/**
 * 習慣新規登録モーダルを閉じる
 */
export function closeHabitCreateModal() {
  const modal = document.getElementById('habitCreateModal');
  if (modal) {
    modal.style.display = 'none';
  }
}

