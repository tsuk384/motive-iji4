// chart-tree.js
// FirestoreのmChartを階層表示
import { initializeFirebase } from "../../common/firebase-utils.js";
import HeaderLoader from "../../common/header-loader.js";
import authManager, { initializeAuth, onAuthStateChange } from "../../common/auth-manager.js";
import { collection, getDocs, doc, setDoc, deleteDoc, addDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  initUserSwitcher as shareInitUserSwitcher,
  openShareModal as shareOpenShareModal,
  closeShareModal as shareCloseShareModal,
  loadShareUserList as shareLoadShareUserList,
  updateShareSelection as shareUpdateShareSelection,
  updateSelectedUsersList as shareUpdateSelectedUsersList,
  removeShareSelection as shareRemoveShareSelection,
  loadSharedWithUsers as shareLoadSharedWithUsers,
  removeSharedUser as shareRemoveSharedUser,
  executeShare as shareExecuteShare,
  registerGlobalFunctions as shareRegisterGlobalFunctions,
  getSharedData as shareGetSharedData
} from '../../common/share-utils.js';

let mChartCache = [];
let isModalOpen = false; // Prevent simultaneous modal opens
let _privateMode = true; // デフォルトでプライベートモードON
let _isOwnChart = false; // Track if viewing own chart
let _uid = null;
let _auth = null;
let _db = null;
let _currentViewingUid = null;
let _sharedWithUsers = [];

// Expand/Collapse state management
let expandedState = {}; // { "1-0": true, "2-0": true, ... }

// Filter state management
let filterMode = 'all'; // 'all', 'middle', 'tracker-only'
let currentTree = null; // Store the current tree for filtering

// Initialize all items as expanded (default state)
function initializeExpandedState(tree) {
  expandedState = {};
  // Initialize all middle items as expanded
  Object.keys(tree.middle).forEach(key => { expandedState[key] = true; });
  // Initialize all minor items as expanded
  Object.keys(tree.minor).forEach(key => { expandedState[key] = true; });
}

// Inline editing state
let editingItemId = null;
let editingElement = null;

async function fetchMChartItems(uid) {
  try {
    // If viewing another user's shared data
    if (_currentViewingUid && _currentViewingUid !== _uid) {
      const sharedMChart = await shareGetSharedData(_uid, _db, _currentViewingUid, 'mChart');
      if (sharedMChart) {
        mChartCache = sharedMChart;
        return sharedMChart;
      }
    }
    
    const mChartRef = collection(window.db, "allowed_users", uid, "mChart");
    const snapshot = await getDocs(mChartRef);
    const items = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      const title = data.title || data.text || '';
      items.push({ id: doc.id, ...data, title });
    });
    mChartCache = items;
    return items;
  } catch (error) {
    console.warn('[fetchMChartItems] Permission denied or error fetching mChart for uid:', uid, error);
    mChartCache = [];
    return [];
  }
}

function buildHierarchy(items) {
  const tree = { major: null, middle: {}, minor: {}, habits: {} };
  items.forEach(item => {
    if (item.id === "0-0") {
      tree.major = item;
    } else if (/^[1-8]-0$/.test(item.id)) {
      tree.middle[item.id] = item;
    } else if (/^[1-8]-[1-8]$/.test(item.id)) {
      tree.minor[item.id] = item;
    } else if (/^[1-8]-[1-8]-\d+$/.test(item.id)) {
      const parent = item.id.split("-").slice(0,2).join("-");
      if (!tree.habits[parent]) tree.habits[parent] = [];
      tree.habits[parent].push(item);
    }
  });
  console.log('[buildHierarchy] habits count:', Object.values(tree.habits).reduce((sum, arr) => sum + arr.length, 0));
  return tree;
}

// Callback function for share-utils executeShare
async function getChartDataCallback() {
  try {
    // Get current user's mChart data
    const userMChartSnapshot = await getDocs(collection(_db, 'allowed_users', _uid, 'mChart'));
    const mChartData = [];
    userMChartSnapshot.forEach(doc => {
      mChartData.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    return {
      mChart: mChartData,
      type: 'chart_tree_data'
    };
  } catch (e) {
    console.error('getChartDataCallback error', e);
    throw e;
  }
}

// Check if item is empty/unfilled
function isItemEmpty(item) {
  if (!item) return true;
  // Check if title is empty, null, or undefined
  const title = item.title || item.text || '';
  // Trim and check if empty string
  if (!title || title.trim() === '') return true;
  // Item has content
  return false;
}

// Check if item should be displayed (considering private mode)
function shouldDisplayItem(item) {
  // Hide empty/unfilled items
  if (isItemEmpty(item)) return false;
  // 常にアイテムを表示する（プライベートモードは文字のみ非表示にする）
  return true;
}

// attach drag & drop and toggle handlers to a li element
function attachLiEvents(li) {
  // enable dragging
  li.setAttribute('draggable', true);
  li.addEventListener('dragstart', e => {
    li.classList.add('dragging');
    e.dataTransfer.setData('text/plain', li.dataset.id);
  });
  li.addEventListener('dragend', () => {
    li.classList.remove('dragging');
  });
  // collapse toggle
  const toggle = li.querySelector('.toggle-btn');
  const childUl = li.querySelector('ul');
  if (toggle && childUl) {
    toggle.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent event bubbling
      if (childUl.style.display === 'none') {
        childUl.style.display = '';
        toggle.textContent = '−';
      } else {
        childUl.style.display = 'none';
        toggle.textContent = '+';
      }
    });
    // Initialize toggle text (check if childUl is visible)
    toggle.textContent = childUl.style.display === 'none' ? '+' : '−';
  } else if (toggle) {
    toggle.style.visibility = 'hidden';
  }
}

// add drop handler to a UL element
function addDragHandlers(ul) {
  ul.addEventListener('dragover', e => {
    e.preventDefault();
  });
  ul.addEventListener('drop', async e => {
    e.preventDefault();
    const draggedId = e.dataTransfer.getData('text/plain');
    const draggedEl = document.querySelector(`li[data-id='${draggedId}']`);
    if (!draggedEl) return;
    ul.appendChild(draggedEl);
    const user = window.firebaseAuth?.currentUser;
    if (!user) return;
    const children = [...ul.querySelectorAll('li')];
    for (let i=0; i<children.length; i++) {
      const el = children[i];
      const id = el.dataset.id;
      await window.setDoc(window.doc(window.db, 'allowed_users', user.uid, 'mChart', id), { sortOrder: i }, { merge: true });
    }
  });
}

// Create inline action buttons for tree items
function createInlineButtons(type, item) {
  const buttonsContainer = document.createElement('div');
  buttonsContainer.className = 'inline-buttons';
  buttonsContainer.addEventListener('click', (e) => e.stopPropagation());
  
  // Edit button (pencil) - Only show for own chart or non-private items
  if (_isOwnChart || !item?.isPrivate) {
    const editBtn = document.createElement('button');
    editBtn.textContent = '✏️';
    editBtn.className = 'inline-btn';
    editBtn.title = '編集';
    editBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openEditModal('edit', type, item); };
    buttonsContainer.appendChild(editBtn);
  }
  
  // Delete button (trash) - Only show for own chart
  if (_isOwnChart) {
    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = '🗑️';
    deleteBtn.className = 'inline-btn';
    deleteBtn.title = '削除';
    deleteBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openEditModal('delete', type, item); };
    buttonsContainer.appendChild(deleteBtn);
  }
  
  // Private toggle button (only for own chart)
  if (_isOwnChart) {
    const privateBtn = document.createElement('button');
    privateBtn.textContent = item.isPrivate ? '🔒' : '🔓';
    privateBtn.className = 'inline-btn';
    privateBtn.title = item.isPrivate ? 'プライベート解除' : 'プライベート設定';
    privateBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); handlePrivateToggle(type, item); };
    buttonsContainer.appendChild(privateBtn);
  }
  
  return buttonsContainer;
}

function renderTree(tree) {
  const container = document.getElementById("chart-tree-container");
  container.innerHTML = "";
  if (!tree.major) {
    container.textContent = "データがありません";
    return;
  }
  
  // Check if viewing shared data (read-only mode)
  const isReadOnly = _currentViewingUid && _currentViewingUid !== _uid;
  
  // Initialize expanded state for all items
  initializeExpandedState(tree);
  
  // Render tree as nested lists
  container.innerHTML = '';
  
  // Helper function to create action buttons
  function createActionButtons(type, item, hasChildren = false) {
    const btnContainer = document.createElement('div');
    btnContainer.style.display = 'flex';
    btnContainer.style.gap = '0.4rem';
    btnContainer.style.whiteSpace = 'nowrap';
    btnContainer.style.justifyContent = 'flex-end';
    btnContainer.style.flexShrink = '0';
    btnContainer.style.marginLeft = 'auto';
    
    // Check if item is hidden:
    // 1. When viewing own chart with privateMode ON and item is private -> hidden (shows 🔓)
    // 2. When viewing other's chart and item is private -> hidden (shows 🔒)
    const isHidden = item.isPrivate && (_isOwnChart ? _privateMode : true);
    
    // Edit button - inline edit
    const editBtn = document.createElement('button');
    editBtn.textContent = '✏️';
    editBtn.className = 'action-btn edit-btn';
    editBtn.style.padding = '4px 6px';
    editBtn.style.fontSize = '1rem';
    if (isHidden || isReadOnly) {
      editBtn.disabled = true;
      editBtn.style.opacity = '0.4';
      editBtn.style.cursor = 'not-allowed';
    } else {
      editBtn.onclick = (e) => { e.stopPropagation(); handleEditInline(type, item); };
    }
    btnContainer.appendChild(editBtn);
    
    // Delete button (not for major items)
    if (type !== 'major') {
      const delBtn = document.createElement('button');
      delBtn.textContent = '🗑️';
      delBtn.className = 'action-btn delete-btn';
      delBtn.style.padding = '4px 6px';
      delBtn.style.fontSize = '1rem';
      if (isHidden || isReadOnly) {
        delBtn.disabled = true;
        delBtn.style.opacity = '0.4';
        delBtn.style.cursor = 'not-allowed';
      } else {
        delBtn.onclick = (e) => { e.stopPropagation(); handleDeleteItem(type, item); };
      }
      btnContainer.appendChild(delBtn);
    }
    
    // Add child button
    if (hasChildren || type !== 'habit') {
      const addBtn = document.createElement('button');
      addBtn.textContent = '➕';
      addBtn.className = 'action-btn add-btn';
      addBtn.style.padding = '4px 6px';
      addBtn.style.fontSize = '1rem';
      if (isHidden || isReadOnly) {
        addBtn.disabled = true;
        addBtn.style.opacity = '0.4';
        addBtn.style.cursor = 'not-allowed';
      } else {
        addBtn.onclick = (e) => { e.stopPropagation(); handleAddChild(type, item); };
      }
      btnContainer.appendChild(addBtn);
    }
    
    // Tracker button for habit items only
    if (type === 'habit' && item.trackerFlag !== undefined) {
      const trackerBtn = document.createElement('button');
      trackerBtn.className = 'action-btn tracker-btn';
      trackerBtn.textContent = item.trackerFlag ? '📌' : '📍';
      trackerBtn.title = item.trackerFlag ? 'トラッカー対象中' : 'トラッカー対象外';
      trackerBtn.style.padding = '4px 6px';
      trackerBtn.style.fontSize = '1rem';
      if (isHidden || isReadOnly) {
        trackerBtn.disabled = true;
        trackerBtn.style.opacity = '0.4';
        trackerBtn.style.cursor = 'not-allowed';
      } else {
        trackerBtn.onclick = (e) => { e.stopPropagation(); toggleTrackerStatus(type, item); };
      }
      btnContainer.insertBefore(trackerBtn, btnContainer.lastChild);
    }
    
    // Private button (only for own chart and habit items)
    if (_isOwnChart && type === 'habit') {
      const privateBtn = document.createElement('button');
      privateBtn.className = 'action-btn private-btn';
      privateBtn.textContent = item.isPrivate ? '🔒' : '🔓';
      privateBtn.title = item.isPrivate ? 'プライベート解除' : 'プライベート設定';
      privateBtn.style.padding = '4px 6px';
      privateBtn.style.fontSize = '1rem';
      if (isHidden || isReadOnly) {
        privateBtn.disabled = true;
        privateBtn.style.opacity = '0.4';
        privateBtn.style.cursor = 'not-allowed';
      } else {
        privateBtn.onclick = (e) => { e.stopPropagation(); handlePrivateToggle(type, item); };
      }
      btnContainer.insertBefore(privateBtn, btnContainer.lastChild);
    }
    
    return btnContainer;
  }
  
  // Create root UL
  const rootUl = document.createElement('ul');
  
  // Major item as root
  const majorLi = document.createElement('li');
  majorLi.className = 'tree-major';
  majorLi.setAttribute('data-id', tree.major.id);
  
  const majorWrapper = document.createElement('div');
  majorWrapper.className = 'tree-item-wrapper';
  majorWrapper.style.display = 'flex';
  majorWrapper.style.alignItems = 'center';
  majorWrapper.style.gap = '0.8rem';
  
  const majorContent = document.createElement('div');
  majorContent.className = 'tree-content';
  majorContent.style.flex = '1';
  
  const majorTitleSpan = document.createElement('span');
  majorTitleSpan.className = 'editable-title';
  majorTitleSpan.textContent = tree.major.title;
  majorTitleSpan.dataset.itemId = tree.major.id;
  majorTitleSpan.dataset.itemType = 'major';
  majorTitleSpan.style.fontWeight = 'bold';
  if (!isReadOnly) {
    majorTitleSpan.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      handleEditInline('major', tree.major);
    });
  } else {
    majorTitleSpan.style.cursor = 'default';
  }
  majorContent.appendChild(majorTitleSpan);
  
  majorWrapper.appendChild(majorContent);
  majorWrapper.appendChild(createActionButtons('major', tree.major, true));
  majorLi.appendChild(majorWrapper);
  
  // Middle items container
  const middleUl = document.createElement('ul');
  const middles = Object.values(tree.middle).sort((a,b)=> {
    const aNum = parseInt(a.id[0]);
    const bNum = parseInt(b.id[0]);
    return aNum - bNum;
  });
  
  middles.forEach((middle) => {
    if (!shouldDisplayItem(middle)) return;
    
    const midLi = document.createElement('li');
    midLi.className = 'tree-middle';
    midLi.setAttribute('data-id', middle.id);
    midLi.setAttribute('draggable', true);
    
    const midWrapper = document.createElement('div');
    midWrapper.className = 'tree-item-wrapper';
    midWrapper.style.display = 'flex';
    midWrapper.style.alignItems = 'center';
    midWrapper.style.gap = '0.8rem';
    
    // Toggle button
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'toggle-btn';
    toggleBtn.textContent = expandedState[middle.id] ? '−' : '+';
    toggleBtn.setAttribute('data-id', middle.id);
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMiddleExpand(middle.id);
    });
    midWrapper.appendChild(toggleBtn);
    
    const midContent = document.createElement('div');
    midContent.className = 'tree-content';
    midContent.style.flex = '1';
    
    const midIdSpan = document.createElement('span');
    midIdSpan.style.fontWeight = 'bold';
    midIdSpan.style.color = '#f39c12';
    midIdSpan.textContent = middle.id + ' ';
    
    const midTitleSpan = document.createElement('span');
    midTitleSpan.className = 'editable-title';
    let midTitle = '';
    let midTitleText = middle.title;
    // Hide private items: for own chart when privateMode is ON, or always for shared charts
    if (middle.isPrivate && (_isOwnChart ? _privateMode : true)) {
      midTitle = '🔒 ';
      midTitleText = '(非表示)';
    }
    midTitleSpan.textContent = midTitle + midTitleText;
    midTitleSpan.dataset.itemId = middle.id;
    midTitleSpan.dataset.itemType = 'middle';
    if (!isReadOnly) {
      midTitleSpan.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        handleEditInline('middle', middle);
      });
    } else {
      midTitleSpan.style.cursor = 'default';
    }
    
    midContent.appendChild(midIdSpan);
    midContent.appendChild(midTitleSpan);
    midWrapper.appendChild(midContent);
    midWrapper.appendChild(createActionButtons('middle', middle, true));
    midLi.appendChild(midWrapper);
    
    // Minor items container
    const minorUl = document.createElement('ul');
    const minors = Object.values(tree.minor)
      .filter(minor => minor.id.startsWith(middle.id[0]+"-"))
      .sort((a,b)=> {
        const aNum = parseInt(a.id[2]);
        const bNum = parseInt(b.id[2]);
        return aNum - bNum;
      });
    
    minors.forEach((minor) => {
      if (!shouldDisplayItem(minor)) return;
      
      const minLi = document.createElement('li');
      minLi.className = 'tree-minor';
      minLi.setAttribute('data-id', minor.id);
      minLi.setAttribute('draggable', true);
      minLi.style.display = expandedState[middle.id] ? 'block' : 'none';
      
      const minWrapper = document.createElement('div');
      minWrapper.className = 'tree-item-wrapper';
      if (minor.trackerFlag) {
        minWrapper.classList.add('tracker-target');
      }
      minWrapper.style.display = 'flex';
      minWrapper.style.alignItems = 'center';
      minWrapper.style.gap = '0.8rem';
      
      // Toggle button
      const minToggleBtn = document.createElement('button');
      minToggleBtn.className = 'toggle-btn';
      minToggleBtn.textContent = expandedState[minor.id] ? '−' : '+';
      minToggleBtn.setAttribute('data-id', minor.id);
      minToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMinorExpand(minor.id);
      });
      minWrapper.appendChild(minToggleBtn);
      
      const minContent = document.createElement('div');
      minContent.className = 'tree-content';
      minContent.style.flex = '1';
      
      const minIdSpan = document.createElement('span');
      minIdSpan.style.fontWeight = 'bold';
      minIdSpan.style.color = '#3498db';
      minIdSpan.textContent = minor.id + ' ';
      
      const minTitleSpan = document.createElement('span');
      minTitleSpan.className = 'editable-title';
      let minTitle = '';
      let minTitleText = minor.title;
      // Hide private items: for own chart when privateMode is ON, or always for shared charts
      if (minor.isPrivate && (_isOwnChart ? _privateMode : true)) {
        minTitle = '🔒 ';
        minTitleText = '(非表示)';
      }
      minTitleSpan.textContent = minTitle + minTitleText;
      minTitleSpan.dataset.itemId = minor.id;
      minTitleSpan.dataset.itemType = 'minor';
      if (!isReadOnly) {
        minTitleSpan.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          handleEditInline('minor', minor);
        });
      } else {
        minTitleSpan.style.cursor = 'default';
      }
      
      minContent.appendChild(minIdSpan);
      minContent.appendChild(minTitleSpan);
      minWrapper.appendChild(minContent);
      minWrapper.appendChild(createActionButtons('minor', minor, true));
      minLi.appendChild(minWrapper);
      
      // Habit items container
      const habitUl = document.createElement('ul');
      const habits = (tree.habits[minor.id] || []).sort((x,y)=> {
        const xNum = parseInt(x.id.split('-')[2]);
        const yNum = parseInt(y.id.split('-')[2]);
        return xNum - yNum;
      });
      
      habits.forEach((habit) => {
        if (!shouldDisplayItem(habit)) return;
        
        const habLi = document.createElement('li');
        habLi.className = 'tree-habit';
        habLi.setAttribute('data-id', habit.id);
        habLi.setAttribute('draggable', true);
        habLi.style.display = expandedState[minor.id] ? 'block' : 'none';
        
        const habWrapper = document.createElement('div');
        habWrapper.className = 'tree-item-wrapper';
        if (habit.trackerFlag) {
          habWrapper.classList.add('tracker-target');
        }
        habWrapper.style.display = 'flex';
        habWrapper.style.alignItems = 'center';
        habWrapper.style.gap = '0.8rem';
        
        const habContent = document.createElement('div');
        habContent.className = 'tree-content';
        habContent.style.flex = '1';
        
        const habIdSpan = document.createElement('span');
        habIdSpan.style.fontWeight = 'bold';
        habIdSpan.style.color = '#2ecc71';
        habIdSpan.textContent = habit.id + ' ';
        
        const habTitleSpan = document.createElement('span');
        habTitleSpan.className = 'editable-title';
        let habTitle = '';
        let habTitleText = habit.title;
        // Hide private items: for own chart when privateMode is ON, or always for shared charts
        if (habit.isPrivate && (_isOwnChart ? _privateMode : true)) {
          habTitle = '🔒 ';
          habTitleText = '(非表示)';
        }
        habTitleSpan.textContent = habTitle + habTitleText;
        habTitleSpan.dataset.itemId = habit.id;
        habTitleSpan.dataset.itemType = 'habit';
        if (!isReadOnly) {
          habTitleSpan.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            handleEditInline('habit', habit);
          });
        } else {
          habTitleSpan.style.cursor = 'default';
        }
        
        habContent.appendChild(habIdSpan);
        habContent.appendChild(habTitleSpan);
        habWrapper.appendChild(habContent);
        habWrapper.appendChild(createActionButtons('habit', habit, false));
        habLi.appendChild(habWrapper);
        
        habitUl.appendChild(habLi);
      });
      
      minLi.appendChild(habitUl);
      minorUl.appendChild(minLi);
    });
    
    midLi.appendChild(minorUl);
    middleUl.appendChild(midLi);
  });
  
  majorLi.appendChild(middleUl);
  rootUl.appendChild(majorLi);
  
  container.appendChild(rootUl);
  
  // Add drag and drop handlers
  rootUl.addEventListener('dragover', e => {
    e.preventDefault();
  });
  rootUl.addEventListener('drop', async e => {
    e.preventDefault();
    const draggedId = e.dataTransfer.getData('text/plain');
    const draggedEl = rootUl.querySelector(`[data-id='${draggedId}']`);
    if (!draggedEl) return;
    
    // Find the closest UL parent to append to
    let targetUL = null;
    if (e.target.closest('li')) {
      const targetLI = e.target.closest('li');
      targetUL = targetLI.querySelector('ul') || targetLI.parentElement;
    }
    if (targetUL) {
      targetUL.appendChild(draggedEl);
    }
    
    const user = window.firebaseAuth?.currentUser;
    if (!user) return;
    
    // Update sort order in Firestore
    const parentLI = draggedEl.parentElement.closest('li');
    const children = [...draggedEl.parentElement.querySelectorAll('> li')];
    for (let i=0; i<children.length; i++) {
      const el = children[i];
      const id = el.dataset.id;
      await window.setDoc(window.doc(window.db, 'allowed_users', user.uid, 'mChart', id), { sortOrder: i }, { merge: true });
    }
  });
}

// Toggle middle item expand/collapse
function toggleMiddleExpand(midId) {
  expandedState[midId] = !expandedState[midId];
  
  // Update all minor items and their habit children under this middle
  const container = document.getElementById('chart-tree-container');
  const midLi = container.querySelector(`li[data-id="${midId}"]`);
  if (midLi) {
    const minorLis = midLi.querySelectorAll(':scope > ul > li');
    minorLis.forEach(minorLi => {
      minorLi.style.display = expandedState[midId] ? 'block' : 'none';
    });
  }
  
  // Update button text
  const btn = container.querySelector(`button[data-id="${midId}"]`);
  if (btn) {
    btn.textContent = expandedState[midId] ? '−' : '+';
  }
}

// Toggle minor item expand/collapse
function toggleMinorExpand(minId) {
  expandedState[minId] = !expandedState[minId];
  
  // Update all habit items under this minor
  const container = document.getElementById('chart-tree-container');
  const minLi = container.querySelector(`li[data-id="${minId}"]`);
  if (minLi) {
    const habitLis = minLi.querySelectorAll(':scope > ul > li');
    habitLis.forEach(habitLi => {
      habitLi.style.display = expandedState[minId] ? 'block' : 'none';
    });
  }
  
  // Update button text
  const btn = container.querySelector(`button[data-id="${minId}"]`);
  if (btn) {
    btn.textContent = expandedState[minId] ? '−' : '+';
  }
}

// Handle private toggle for items
async function handlePrivateToggle(type, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) {
    alert('ログインされていません');
    return;
  }

  try {
    const newPrivateState = !item.isPrivate;
    const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
    await window.setDoc(docRef, { 
      isPrivate: newPrivateState,
      updatedAt: window.serverTimestamp()
    }, { merge: true });
    
    // Update the item in cache
    const cachedItem = mChartCache.find(i => i.id === item.id);
    if (cachedItem) {
      cachedItem.isPrivate = newPrivateState;
    }
    
    // Reload tree
    const items = await fetchMChartItems(user.uid);
    const tree = buildHierarchy(items);
    renderTree(tree);
  } catch (e) {
    alert('プライベート設定の変更に失敗しました: ' + e.message);
    console.error(e);
  }
}

// action buttons removed: use dblclick for edit and context menu for add/delete

// Inline edit function
async function handleEditInline(type, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) {
    alert('ログインされていません');
    return;
  }

  // Check if item is hidden:
  // 1. When viewing own chart with privateMode ON and item is private -> hidden
  // 2. When viewing other's chart and item is private -> hidden
  if (item.isPrivate && (_isOwnChart ? _privateMode : true)) {
    alert('非表示項目は編集できません');
    return;
  }

  // Find the title span by data-item-id attribute
  const titleSpan = document.querySelector(`span[data-item-id="${item.id}"]`);
  if (!titleSpan) {
    console.error('Title span not found for item:', item.id);
    return;
  }
  
  if (editingItemId) {
    console.warn('Already editing item:', editingItemId);
    return; // Already editing
  }

  editingItemId = item.id;
  editingElement = titleSpan;
  // Use the actual item.title, not the displayed text which may have 🔒 prefix
  const originalTitle = item.title;

  // Create input field
  const input = document.createElement('input');
  input.type = 'text';
  input.value = originalTitle;
  input.style.fontFamily = 'monospace';
  input.style.fontSize = '0.95rem';
  input.style.border = '2px solid #3498db';
  input.style.borderRadius = '4px';
  input.style.padding = '0.3rem';
  input.style.flex = '1';
  input.style.minWidth = '100px';
  input.style.marginRight = '0.5rem';

  const saveEdit = async () => {
    const newTitle = input.value.trim();
    if (!newTitle) {
      input.replaceWith(titleSpan);
      editingItemId = null;
      return;
    }

    try {
      const docRef = doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
      await setDoc(docRef, {
        title: newTitle,
        updatedAt: window.serverTimestamp()
      }, { merge: true });

      // Update local cache
      const cachedItem = mChartCache.find(i => i.id === item.id);
      if (cachedItem) {
        cachedItem.title = newTitle;
      }

      input.replaceWith(titleSpan);
      editingItemId = null;

      // Reload tree to reflect changes
      const items = await fetchMChartItems(user.uid);
      const tree = buildHierarchy(items);
      renderTree(tree);
    } catch (e) {
      alert('編集に失敗しました: ' + e.message);
      input.replaceWith(titleSpan);
      editingItemId = null;
    }
  };

  input.onblur = saveEdit;
  input.onkeydown = (e) => {
    if (e.key === 'Enter') saveEdit();
    if (e.key === 'Escape') {
      input.replaceWith(titleSpan);
      editingItemId = null;
    }
  };

  titleSpan.replaceWith(input);
  input.focus();
  input.select();
}

// Add child function
async function handleAddChild(type, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) {
    alert('ログインされていません');
    return;
  }

  // Check if item is hidden:
  // 1. When viewing own chart with privateMode ON and item is private -> hidden
  // 2. When viewing other's chart and item is private -> hidden
  if (item.isPrivate && (_isOwnChart ? _privateMode : true)) {
    alert('非表示項目には子項目を追加できません');
    return;
  }

  // Generate new ID based on type
  let newId = '';
  try {
    if (type === 'major') {
      // Add middle item to major
      const existingMiddles = mChartCache.filter(i => /^[1-8]-0$/.test(i.id));
      const usedNums = existingMiddles.map(m => parseInt(m.id[0])).sort((a,b) => a - b);
      // Find the first available number
      let newNum = 1;
      while (usedNums.includes(newNum) && newNum <= 8) {
        newNum++;
      }
      newId = `${newNum}-0`;
    } else if (type === 'middle') {
      // Add minor item to middle
      const middleNum = item.id[0];
      const existingMinors = mChartCache.filter(i => i.id.startsWith(middleNum + '-') && /^[1-8]-[1-8]$/.test(i.id));
      const usedNums = existingMinors.map(m => parseInt(m.id[2])).sort((a,b) => a - b);
      // Find the first available number
      let newNum = 1;
      while (usedNums.includes(newNum) && newNum <= 8) {
        newNum++;
      }
      newId = `${middleNum}-${newNum}`;
    } else if (type === 'minor') {
      // Add habit item to minor
      const [maj, minNum] = item.id.split('-');
      const existingHabits = mChartCache.filter(i => i.id.startsWith(`${maj}-${minNum}-`));
      const usedNums = existingHabits.map(h => parseInt(h.id.split('-')[2])).sort((a,b) => a - b);
      // Find the first available number
      let newNum = 1;
      while (usedNums.includes(newNum)) {
        newNum++;
      }
      newId = `${maj}-${minNum}-${newNum}`;
    }

    // Create new item with all required fields
    const docRef = doc(window.db, 'allowed_users', user.uid, 'mChart', newId);
    
    // Determine parent mandala ID based on type
    let parentMandalaId = '';
    if (type === 'major') {
      // Major item has no parent
      parentMandalaId = '';
    } else if (type === 'middle') {
      // Middle item's parent is the major (same first digit with -0)
      parentMandalaId = item.id; // item.id is X-0
    } else if (type === 'minor') {
      // Minor item's parent is the middle
      parentMandalaId = item.id; // item.id is X-Y
    } else if (type === 'habit') {
      // Habit item's parent is the minor
      parentMandalaId = item.id; // item.id is X-Y-Z
    }

    // Determine sortOrder based on existing siblings
    let sortOrder = 0;
    if (type === 'major') {
      const siblings = mChartCache.filter(i => /^[1-8]-0$/.test(i.id));
      sortOrder = Math.max(...siblings.map(s => s.sortOrder || 0), 0) + 1;
    } else if (type === 'middle') {
      const siblings = mChartCache.filter(i => i.id.startsWith(item.id[0] + '-') && /^[1-8]-[1-9]$/.test(i.id));
      sortOrder = Math.max(...siblings.map(s => s.sortOrder || 0), 0) + 1;
    } else if (type === 'minor') {
      const siblings = mChartCache.filter(i => i.id.startsWith(item.id[0] + '-' + item.id[2] + '-'));
      sortOrder = Math.max(...siblings.map(s => s.sortOrder || 0), 0) + 1;
    }

    await setDoc(docRef, {
      id: newId,
      title: '新しい項目',
      text: '新しい項目',
      isPrivate: false,
      isTrackerItem: type === 'minor' ? true : false,
      trackerFlag: type === 'minor' ? true : false,
      createdAt: window.serverTimestamp(),
      updatedAt: window.serverTimestamp(),
      type: type === 'major' ? 'goal' : type === 'middle' ? 'sub-goal' : type === 'minor' ? 'implementation' : 'habit',
      aggregationType: 'symbols',
      symbols: ['〇', '△', '×'],
      parentMandalaId: parentMandalaId,
      sortOrder: sortOrder
    });
    
    console.log(`[handleAddChild] Created ${type} item:`, { id: newId, trackerFlag: type === 'minor' ? true : false });

    // Reload tree
    const items = await fetchMChartItems(user.uid);
    const tree = buildHierarchy(items);
    renderTree(tree);

    // Focus on the new item for editing
    setTimeout(() => {
      const newTitleSpan = document.querySelector(`span[data-item-id="${newId}"]`);
      if (newTitleSpan) {
        handleEditInline(type === 'major' ? 'middle' : type === 'middle' ? 'minor' : 'habit', { id: newId, title: '新しい項目' });
      }
    }, 100);
  } catch (e) {
    alert('項目の追加に失敗しました: ' + e.message);
  }
}

// Delete item function - move to backlog
async function handleDeleteItem(type, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) {
    alert('ログインされていません');
    return;
  }

  // Check if item is hidden:
  // 1. When viewing own chart with privateMode ON and item is private -> hidden
  // 2. When viewing other's chart and item is private -> hidden
  if (item.isPrivate && (_isOwnChart ? _privateMode : true)) {
    alert('非表示項目は削除できません');
    return;
  }

  if (!confirm(`"${item.title}"を削除してバックログに移動しますか？`)) return;

  try {
    // Add to backlog
    const backlogRef = collection(window.db, 'allowed_users', user.uid, 'backlog');
    const backlogData = {
      id: item.id,
      title: item.title,
      type: type,
      isPrivate: item.isPrivate || false,
      originalData: item,
      deletedAt: window.serverTimestamp()
    };
    console.log('[BACKLOG] Adding item to backlog:', {
      id: item.id,
      title: item.title,
      isPrivate: item.isPrivate,
      type: type
    });
    await addDoc(backlogRef, backlogData);

    // Delete from mChart
    const docRef = doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
    await deleteDoc(docRef);

    // Reload tree
    const items = await fetchMChartItems(user.uid);
    const tree = buildHierarchy(items);
    renderTree(tree);
    
    // Reload backlog
    loadBacklog();
  } catch (e) {
    alert('削除に失敗しました: ' + e.message);
  }
}

// Load backlog items
async function loadBacklog() {
  const user = window.firebaseAuth?.currentUser;
  if (!user) return;

  try {
    const backlogRef = collection(window.db, 'allowed_users', user.uid, 'backlog');
    const snapshot = await getDocs(backlogRef);
    const backlogContainer = document.getElementById('backlog-container');
    
    console.log('[BACKLOG] Loading backlog. Private mode:', _privateMode);
    console.log('[BACKLOG] Total items in backlog:', snapshot.size);
    
    if (snapshot.empty) {
      backlogContainer.textContent = 'バックログは空です';
      return;
    }

    backlogContainer.innerHTML = '';
    let displayedCount = 0;
    let skippedCount = 0;
    
    snapshot.forEach(doc => {
      const item = doc.data();
      
      console.log('[BACKLOG] Processing item:', {
        id: item.id,
        title: item.title,
        isPrivate: item.isPrivate,
        type: item.type,
        privateMode: _privateMode,
        isOwnChart: _isOwnChart,
        willSkip: item.isPrivate && (_isOwnChart ? _privateMode : true)
      });
      
      // Skip private items: for own chart when privateMode is ON, or always for shared charts
      if (item.isPrivate && (_isOwnChart ? _privateMode : true)) {
        console.log('[BACKLOG] Skipping private item:', item.title);
        skippedCount++;
        return;
      }
      const itemDiv = document.createElement('div');
      itemDiv.style.fontFamily = 'monospace';
      itemDiv.style.marginBottom = '0.5rem';
      itemDiv.style.padding = '0.5rem';
      itemDiv.style.backgroundColor = '#f9f9f9';
      itemDiv.style.borderLeft = '3px solid #ccc';
      
      itemDiv.textContent = `${item.id}  ${item.title} [${item.type}]`;
      
      // Restore button
      const restoreBtn = document.createElement('button');
      restoreBtn.textContent = '復元';
      restoreBtn.style.marginLeft = '1rem';
      restoreBtn.onclick = () => restoreFromBacklog(doc.id, item);
      itemDiv.appendChild(restoreBtn);
      
      // Delete button
      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = '削除';
      deleteBtn.style.marginLeft = '0.5rem';
      deleteBtn.style.color = '#d32f2f';
      deleteBtn.onclick = () => deleteFromBacklogPermanently(doc.id, item);
      itemDiv.appendChild(deleteBtn);
      
      backlogContainer.appendChild(itemDiv);
      displayedCount++;
    });
    
    console.log('[BACKLOG] Display summary - Displayed:', displayedCount, 'Skipped:', skippedCount);
  } catch (e) {
    console.error('Failed to load backlog:', e);
  }
}

// Restore item from backlog
async function restoreFromBacklog(backlogDocId, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) return;

  // Check if item already exists in mChart
  const existingItem = mChartCache.find(i => i.id === item.id);
  if (existingItem) {
    const overwrite = confirm(`項目 "${item.id}" は既に存在します。上書きしますか？`);
    if (!overwrite) return;
  }

  try {
    // Restore to mChart
    const docRef = doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
    await setDoc(docRef, item.originalData);

    // Delete from backlog
    const backlogDocRef = doc(window.db, 'allowed_users', user.uid, 'backlog', backlogDocId);
    await deleteDoc(backlogDocRef);

    // Reload
    const items = await fetchMChartItems(user.uid);
    const tree = buildHierarchy(items);
    renderTree(tree);
    loadBacklog();
  } catch (e) {
    alert('復元に失敗しました: ' + e.message);
  }
}

// Permanently delete item from backlog
async function deleteFromBacklogPermanently(backlogDocId, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) return;

  if (!confirm(`"${item.id}  ${item.title}" をバックログから完全に削除しますか？この操作は取り消せません。`)) {
    return;
  }

  try {
    // Delete from backlog
    const backlogDocRef = doc(window.db, 'allowed_users', user.uid, 'backlog', backlogDocId);
    await deleteDoc(backlogDocRef);

    // Reload backlog
    loadBacklog();
  } catch (e) {
    alert('削除に失敗しました: ' + e.message);
  }
}

// Toggle tracker status for habit items
async function toggleTrackerStatus(type, item) {
  const user = window.firebaseAuth?.currentUser;
  if (!user) {
    alert('ログインされていません');
    return;
  }

  // Check if item is hidden
  if (item.isPrivate && (_isOwnChart ? _privateMode : true)) {
    alert('非表示項目は編集できません');
    return;
  }

  try {
    const docRef = doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
    const newStatus = !item.trackerFlag;
    
    await setDoc(docRef, {
      trackerFlag: newStatus,
      isTrackerItem: newStatus,
      updatedAt: window.serverTimestamp()
    }, { merge: true });

    // Update local cache
    const cachedItem = mChartCache.find(i => i.id === item.id);
    if (cachedItem) {
      cachedItem.trackerFlag = newStatus;
      cachedItem.isTrackerItem = newStatus;
    }

    // Reload tree to reflect changes
    const items = await fetchMChartItems(user.uid);
    const tree = buildHierarchy(items);
    renderTree(tree);
  } catch (e) {
    alert('トラッカー状態の変更に失敗しました: ' + e.message);
  }
}

function openEditModal(mode, type, item) {
  // Prevent simultaneous modal opens
  if (isModalOpen) return;
  
  // 共有相手がプライベート項目をクリックした場合は処理を中止
  if (!_isOwnChart && mode === 'edit' && item?.isPrivate) {
    alert('このデータはプライベート設定されており、表示できません。');
    return;
  }
  
  // For major type in edit mode, show additional options
  if (type === 'major' && mode === 'edit') {
    isModalOpen = true;
    showMajorEditOptionsModal(item).then(async action => {
      try {
        isModalOpen = false;
        if (!action) return; // cancelled
        
        if (action === 'edit') {
          // Show standard edit modal
          isModalOpen = true;
          await handleMajorEdit(item);
          isModalOpen = false;
        } else if (action === 'add-middle') {
          // Show middle add modal
          isModalOpen = true;
          await handleAddMiddleToMajor(item);
          isModalOpen = false;
        }
      } catch (e) {
        console.error('[openEditModal] error handling major options', e);
        isModalOpen = false;
      }
    }).catch(() => {
      isModalOpen = false;
    });
    return;
  }
  
  // For middle type in edit mode, show additional options
  if (type === 'middle' && mode === 'edit') {
    isModalOpen = true;
    showMiddleEditOptionsModal(item).then(async action => {
      try {
        isModalOpen = false;
        if (!action) return; // cancelled
        
        if (action === 'edit') {
          // Show standard edit modal
          isModalOpen = true;
          await handleMiddleEdit(item);
          isModalOpen = false;
        } else if (action === 'add-minor') {
          // Show minor add modal
          isModalOpen = true;
          await handleAddMinorToMiddle(item);
          isModalOpen = false;
        }
      } catch (e) {
        console.error('[openEditModal] error handling middle options', e);
        isModalOpen = false;
      }
    }).catch(() => {
      isModalOpen = false;
    });
    return;
  }
  
  // For minor type in edit mode, show additional options
  if (type === 'minor' && mode === 'edit') {
    isModalOpen = true;
    showMinorEditOptionsModal(item).then(async action => {
      try {
        isModalOpen = false;
        if (!action) return; // cancelled
        
        if (action === 'edit') {
          // Show standard edit modal
          isModalOpen = true;
          await handleMinorEdit(item);
          isModalOpen = false;
        } else if (action === 'add-habit') {
          // Show habit add modal
          isModalOpen = true;
          await handleAddHabitToMinor(item);
          isModalOpen = false;
        }
      } catch (e) {
        console.error('[openEditModal] error handling minor options', e);
        isModalOpen = false;
      }
    }).catch(() => {
      isModalOpen = false;
    });
    return;
  }
  
  // For habit type in edit mode, show additional options
  if (type === 'habit' && mode === 'edit') {
    isModalOpen = true;
    showHabitEditOptionsModal(item).then(async action => {
      try {
        isModalOpen = false;
        if (!action) return; // cancelled
        
        if (action === 'edit') {
          // Show standard edit modal
          isModalOpen = true;
          await handleHabitEdit(item);
          isModalOpen = false;
        }
      } catch (e) {
        console.error('[openEditModal] error handling habit options', e);
        isModalOpen = false;
      }
    }).catch(() => {
      isModalOpen = false;
    });
    return;
  }
  
  isModalOpen = true;
  console.log('[openEditModal] mode=', mode, 'type=', type, 'item=', item);
  // Provide default ID suggestion for add operations
  const defaultId = mode === 'add' ? getSuggestedId(type, item) : item?.id || '';
  const showItem = { id: defaultId, title: item?.title, trackerFlag: item?.trackerFlag };
  if (mode === 'add' && item?.id) showItem.parentId = item.id; // pass parent id for add
  if (mode !== 'add' && item?.parentMandalaId) showItem.parentMandalaId = item.parentMandalaId;
  showModal(mode, type, showItem, _privateMode).then(async result => {
    try {
      if (!result) return; // cancel
      const user = window.firebaseAuth?.currentUser;
      if (!user) throw new Error('ログインされていません');
      const id = result.id;
      const data = { title: result.title, text: result.title };
      if (type === 'habit') data.trackerFlag = !!result.trackerFlag;
      if (mode === 'add') {
        if (item?.id) {
          // For child items, set parentMandalaId
          data.parentMandalaId = item.id;
        }
        if (type === 'habit') {
          data.type = 'implementation';
          data.aggregationType = 'symbols'; // デフォルトで記号追跡を使用
          data.symbols = ['〇', '△', '×']; // デフォルトシンボル
        } else {
          data.type = 'mandala';
        }
        data.createdAt = window.serverTimestamp();
        data.updatedAt = window.serverTimestamp();
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', id);
        console.log('[openEditModal] setDoc add ->', id, data);
        await window.setDoc(docRef, data);
      } else if (mode === 'edit') {
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
        data.updatedAt = window.serverTimestamp();
        console.log('[openEditModal] setDoc edit ->', item.id, data);
        await window.setDoc(docRef, data, { merge: true });
      } else if (mode === 'delete') {
        const items = mChartCache;
        const tree = buildHierarchy(items);
        // find children
        const children = getChildIds(item, tree);
        if (children.length > 0) {
          if (!confirm(`この項目には ${children.length} 個の子ノードがあります。子を含めて削除しますか？(OK=削除 / Cancel=中止)`)) return;
          // delete children first
          for (const childId of children) {
            console.log('[openEditModal] deleting child ->', childId);
            await window.deleteDoc(window.doc(window.db, 'allowed_users', user.uid, 'mChart', childId));
          }
        }
        if (!confirm(`本当に削除しますか？ ${item.id}: ${item.title}`)) return;
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', item.id);
        console.log('[openEditModal] deleting ->', item.id);
        await window.deleteDoc(docRef);
      }
      // reload
      const items = await fetchMChartItems(user.uid);
      const tree = buildHierarchy(items);
      renderTree(tree);
    } catch (e) {
      alert('操作に失敗しました: ' + e.message);
      console.error(e);
    } finally {
      isModalOpen = false;
    }
  }).catch(() => {
    isModalOpen = false;
  });
}

// Show options modal for minor item edit
function showMinorEditOptionsModal(minor) {
  return new Promise((resolve, reject) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = '';
    const bg = document.createElement('div');
    bg.className = 'edit-modal-bg';
    const modal = document.createElement('div');
    modal.className = 'edit-modal';
    
    const title = document.createElement('h3');
    title.className = 'edit-modal-title';
    title.textContent = `小項目: ${minor.id} - ${minor.title}`;
    modal.appendChild(title);
    
    const optionsContainer = document.createElement('div');
    optionsContainer.style.cssText = 'display:flex;flex-direction:column;gap:0.8rem;margin:1rem 0;';
    
    // Option 1: Edit minor
    const editBtn = document.createElement('button');
    editBtn.className = 'edit-modal-save';
    editBtn.textContent = '✏️ 小項目を編集';
    editBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    editBtn.onclick = () => {
      root.innerHTML = '';
      resolve('edit');
    };
    optionsContainer.appendChild(editBtn);
    
    // Option 2: Add habit to this minor
    const addHabitBtn = document.createElement('button');
    addHabitBtn.className = 'edit-modal-save';
    addHabitBtn.textContent = '➕ 習慣項目を追加';
    addHabitBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    addHabitBtn.onclick = () => {
      root.innerHTML = '';
      resolve('add-habit');
    };
    optionsContainer.appendChild(addHabitBtn);
    
    // Cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'edit-modal-cancel';
    cancelBtn.textContent = '❌ キャンセル';
    cancelBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    cancelBtn.onclick = () => {
      root.innerHTML = '';
      resolve(null);
    };
    optionsContainer.appendChild(cancelBtn);
    
    modal.appendChild(optionsContainer);
    bg.appendChild(modal);
    root.appendChild(bg);
  });
}

// Show habit edit options modal
function showHabitEditOptionsModal(habit) {
  return new Promise((resolve, reject) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = '';
    const bg = document.createElement('div');
    bg.className = 'edit-modal-bg';
    const modal = document.createElement('div');
    modal.className = 'edit-modal';
    
    const title = document.createElement('h3');
    title.className = 'edit-modal-title';
    title.textContent = `習慣項目: ${habit.id} - ${habit.title}`;
    modal.appendChild(title);
    
    const optionsContainer = document.createElement('div');
    optionsContainer.style.cssText = 'display:flex;flex-direction:column;gap:0.8rem;margin:1rem 0;';
    
    // Option 1: Edit habit
    const editBtn = document.createElement('button');
    editBtn.className = 'edit-modal-save';
    editBtn.textContent = '✏️ 習慣項目を編集';
    editBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    editBtn.onclick = () => {
      root.innerHTML = '';
      resolve('edit');
    };
    optionsContainer.appendChild(editBtn);
    
    // Cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'edit-modal-cancel';
    cancelBtn.textContent = '❌ キャンセル';
    cancelBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    cancelBtn.onclick = () => {
      root.innerHTML = '';
      resolve(null);
    };
    optionsContainer.appendChild(cancelBtn);
    
    modal.appendChild(optionsContainer);
    bg.appendChild(modal);
    root.appendChild(bg);
  });
}

// Handle habit edit
async function handleHabitEdit(habit) {
  const defaultId = habit.id;
  const showItem = { id: defaultId, title: habit.title, trackerFlag: habit.trackerFlag, isPrivate: habit.isPrivate };
  
  return new Promise((resolve, reject) => {
    showModal('edit', 'habit', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const data = { title: result.title, text: result.title, trackerFlag: !!result.trackerFlag };
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', habit.id);
        data.updatedAt = window.serverTimestamp();
        console.log('[handleHabitEdit] updating ->', habit.id, data);
        await window.setDoc(docRef, data, { merge: true });
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('編集に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

// Show major edit options modal
function showMajorEditOptionsModal(major) {
  return new Promise((resolve, reject) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = '';
    const bg = document.createElement('div');
    bg.className = 'edit-modal-bg';
    const modal = document.createElement('div');
    modal.className = 'edit-modal';
    
    const title = document.createElement('h3');
    title.className = 'edit-modal-title';
    title.textContent = `大項目: ${major.id} - ${major.title}`;
    modal.appendChild(title);
    
    const optionsContainer = document.createElement('div');
    optionsContainer.style.cssText = 'display:flex;flex-direction:column;gap:0.8rem;margin:1rem 0;';
    
    // Option 1: Edit major
    const editBtn = document.createElement('button');
    editBtn.className = 'edit-modal-save';
    editBtn.textContent = '✏️ 大項目を編集';
    editBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    editBtn.onclick = () => {
      root.innerHTML = '';
      resolve('edit');
    };
    optionsContainer.appendChild(editBtn);
    
    // Option 2: Add middle to this major
    const addMiddleBtn = document.createElement('button');
    addMiddleBtn.className = 'edit-modal-save';
    addMiddleBtn.textContent = '➕ 中項目を追加';
    addMiddleBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    
    // Check if all middle items (1-0 to 8-0) are already filled
    const existingMiddles = new Set(mChartCache.filter(i => /^[1-8]-0$/.test(i.id)).map(i => i.id));
    const allMiddlesFilled = existingMiddles.size === 8;
    
    if (allMiddlesFilled) {
      addMiddleBtn.disabled = true;
      addMiddleBtn.style.opacity = '0.5';
      addMiddleBtn.style.cursor = 'not-allowed';
      addMiddleBtn.textContent = '➕ 中項目を追加（満杯）';
    } else {
      addMiddleBtn.onclick = () => {
        root.innerHTML = '';
        resolve('add-middle');
      };
    }
    optionsContainer.appendChild(addMiddleBtn);
    
    // Cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'edit-modal-cancel';
    cancelBtn.textContent = '❌ キャンセル';
    cancelBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    cancelBtn.onclick = () => {
      root.innerHTML = '';
      resolve(null);
    };
    optionsContainer.appendChild(cancelBtn);
    
    modal.appendChild(optionsContainer);
    bg.appendChild(modal);
    root.appendChild(bg);
  });
}

// Handle major edit
async function handleMajorEdit(major) {
  const defaultId = major.id;
  const showItem = { id: defaultId, title: major.title, trackerFlag: major.trackerFlag, isPrivate: major.isPrivate };
  
  return new Promise((resolve, reject) => {
    showModal('edit', 'major', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const data = { title: result.title, text: result.title };
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', major.id);
        data.updatedAt = window.serverTimestamp();
        console.log('[handleMajorEdit] updating ->', major.id, data);
        await window.setDoc(docRef, data, { merge: true });
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('編集に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

// Handle add middle to major
async function handleAddMiddleToMajor(major) {
  const suggestedId = getSuggestedId('middle', major);
  const showItem = { id: suggestedId, title: '', trackerFlag: false, parentId: major.id };
  
  return new Promise((resolve, reject) => {
    showModal('add', 'middle', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const id = result.id;
        const data = { 
          title: result.title, 
          text: result.title,
          parentMandalaId: major.id,
          type: 'mandala',
          createdAt: window.serverTimestamp(),
          updatedAt: window.serverTimestamp()
        };
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', id);
        console.log('[handleAddMiddleToMajor] creating ->', id, data);
        await window.setDoc(docRef, data);
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('追加に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

// Show middle edit options modal
function showMiddleEditOptionsModal(middle) {
  return new Promise((resolve, reject) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = '';
    const bg = document.createElement('div');
    bg.className = 'edit-modal-bg';
    const modal = document.createElement('div');
    modal.className = 'edit-modal';
    
    const title = document.createElement('h3');
    title.className = 'edit-modal-title';
    title.textContent = `中項目: ${middle.id} - ${middle.title}`;
    modal.appendChild(title);
    
    const optionsContainer = document.createElement('div');
    optionsContainer.style.cssText = 'display:flex;flex-direction:column;gap:0.8rem;margin:1rem 0;';
    
    // Option 1: Edit middle
    const editBtn = document.createElement('button');
    editBtn.className = 'edit-modal-save';
    editBtn.textContent = '✏️ 中項目を編集';
    editBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    editBtn.onclick = () => {
      root.innerHTML = '';
      resolve('edit');
    };
    optionsContainer.appendChild(editBtn);
    
    // Option 2: Add minor to this middle
    const addMinorBtn = document.createElement('button');
    addMinorBtn.className = 'edit-modal-save';
    addMinorBtn.textContent = '➕ 小項目を追加';
    addMinorBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    addMinorBtn.onclick = () => {
      root.innerHTML = '';
      resolve('add-minor');
    };
    optionsContainer.appendChild(addMinorBtn);
    
    // Cancel button
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'edit-modal-cancel';
    cancelBtn.textContent = '❌ キャンセル';
    cancelBtn.style.cssText = 'padding:0.8rem;font-size:0.95rem;border:none;border-radius:4px;cursor:pointer;';
    cancelBtn.onclick = () => {
      root.innerHTML = '';
      resolve(null);
    };
    optionsContainer.appendChild(cancelBtn);
    
    modal.appendChild(optionsContainer);
    bg.appendChild(modal);
    root.appendChild(bg);
  });
}

// Handle middle edit
async function handleMiddleEdit(middle) {
  const defaultId = middle.id;
  const showItem = { id: defaultId, title: middle.title, trackerFlag: middle.trackerFlag, isPrivate: middle.isPrivate };
  
  return new Promise((resolve, reject) => {
    showModal('edit', 'middle', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const data = { title: result.title, text: result.title };
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', middle.id);
        data.updatedAt = window.serverTimestamp();
        console.log('[handleMiddleEdit] updating ->', middle.id, data);
        await window.setDoc(docRef, data, { merge: true });
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('編集に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

// Handle add minor to middle
async function handleAddMinorToMiddle(middle) {
  const suggestedId = getSuggestedId('minor', middle);
  const showItem = { id: suggestedId, title: '', trackerFlag: false, parentId: middle.id };
  
  return new Promise((resolve, reject) => {
    showModal('add', 'minor', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const id = result.id;
        const data = { 
          title: result.title, 
          text: result.title,
          parentMandalaId: middle.id,
          type: 'mandala',
          createdAt: window.serverTimestamp(),
          updatedAt: window.serverTimestamp()
        };
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', id);
        console.log('[handleAddMinorToMiddle] creating ->', id, data);
        await window.setDoc(docRef, data);
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('追加に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

// Handle minor edit
async function handleMinorEdit(minor) {
  const defaultId = minor.id;
  const showItem = { id: defaultId, title: minor.title, trackerFlag: minor.trackerFlag, isPrivate: minor.isPrivate };
  
  return new Promise((resolve, reject) => {
    showModal('edit', 'minor', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const data = { title: result.title, text: result.title };
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', minor.id);
        data.updatedAt = window.serverTimestamp();
        console.log('[handleMinorEdit] updating ->', minor.id, data);
        await window.setDoc(docRef, data, { merge: true });
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('編集に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

// Handle add habit to minor
async function handleAddHabitToMinor(minor) {
  const suggestedId = getSuggestedId('habit', minor);
  const showItem = { id: suggestedId, title: '', trackerFlag: false, parentId: minor.id };
  
  return new Promise((resolve, reject) => {
    showModal('add', 'habit', showItem, _privateMode).then(async result => {
      try {
        if (!result) {
          resolve(null);
          return;
        }
        const user = window.firebaseAuth?.currentUser;
        if (!user) throw new Error('ログインされていません');
        
        const id = result.id;
        const data = { 
          title: result.title, 
          text: result.title,
          parentMandalaId: minor.id,
          type: 'implementation',
          trackerFlag: !!result.trackerFlag,
          aggregationType: 'symbols', // デフォルトで記号追跡を使用
          symbols: ['〇', '△', '×'], // デフォルトシンボル
          createdAt: window.serverTimestamp(),
          updatedAt: window.serverTimestamp()
        };
        
        const docRef = window.doc(window.db, 'allowed_users', user.uid, 'mChart', id);
        console.log('[handleAddHabitToMinor] adding habit ->', id, data);
        await window.setDoc(docRef, data);
        
        // reload
        const items = await fetchMChartItems(user.uid);
        const tree = buildHierarchy(items);
        renderTree(tree);
        resolve(true);
      } catch (e) {
        alert('習慣項目の追加に失敗しました: ' + e.message);
        console.error(e);
        reject(e);
      }
    }).catch(reject);
  });
}

function getSuggestedId(type, parent) {
  if (!parent && type === 'major') return '0-0';
  if (type === 'middle') {
    // find next 1-8 available for middle ids
    const mids = new Set(mChartCache.filter(i => /^[1-8]-0$/.test(i.id)).map(i => parseInt(i.id[0], 10)));
    for (let n = 1; n <= 8; n++) if (!mids.has(n)) return `${n}-0`;
    return `8-0`;
  }
  if (type === 'minor' && parent) {
    const prefix = parent.id.split('-')[0];
    const minorsSet = new Set(mChartCache.filter(i => new RegExp(`^${prefix}-[1-8]$`).test(i.id)).map(i => parseInt(i.id.split('-')[1], 10)));
    // If parent is a minor like '1-1', prefer next index after the selected minor
    const mParts = parent.id.split('-');
    // if parent is a middle (xx-0) but a hint for selected minor was provided, prefer that
    if (mParts.length === 2 && mParts[1] === '0' && parent.hintSelected && /^\d+-\d+$/.test(parent.hintSelected)) {
      const selectedIdx = parseInt(parent.hintSelected.split('-')[1], 10);
      for (let n = selectedIdx + 1; n <= 8; n++) if (!minorsSet.has(n)) return `${prefix}-${n}`;
      for (let n = 1; n < selectedIdx; n++) if (!minorsSet.has(n)) return `${prefix}-${n}`;
    }
    if (mParts.length === 2 && mParts[1] !== '0') {
      const selectedIdx = parseInt(mParts[1], 10);
      // try after selectedIdx
      for (let n = selectedIdx + 1; n <= 8; n++) if (!minorsSet.has(n)) return `${prefix}-${n}`;
      // otherwise find an earlier empty slot
      for (let n = 1; n < selectedIdx; n++) if (!minorsSet.has(n)) return `${prefix}-${n}`;
    }
    // default: first available slot 1..8
    for (let n = 1; n <= 8; n++) if (!minorsSet.has(n)) return `${prefix}-${n}`;
    return `${prefix}-8`;
  }
  if (type === 'habit' && parent) {
    const prefix = parent.id; // e.g., 1-1
    const regex = new RegExp(`^${prefix}-(\\d+)$`);
    const suffixes = mChartCache.filter(i => regex.test(i.id)).map(i => parseInt(i.id.split('-')[2], 10));
    const set = new Set(suffixes);
    let n = 1;
    while (set.has(n)) n++;
    return `${prefix}-${n}`;
  }
  return '';
}

function getChildIds(item, tree) {
  const ids = [];
  if (!item) return ids;
  const id = item.id;
  // major -> middle
  if (id === '0-0') {
    Object.keys(tree.middle).forEach(mid => {
      ids.push(mid);
      // add minors and habits
      Object.keys(tree.minor).filter(mn => mn.startsWith(mid[0]+'-')).forEach(mn => {
        ids.push(mn);
        const hab = tree.habits[mn] || [];
        hab.forEach(h => ids.push(h.id));
      });
    });
  } else if (/^[1-8]-0$/.test(id)) {
    // middle -> minors
    Object.keys(tree.minor).filter(mn => mn.startsWith(id[0]+'-')).forEach(mn => {
      ids.push(mn);
      const hab = tree.habits[mn] || [];
      hab.forEach(h => ids.push(h.id));
    });
  } else if (/^[1-8]-[1-8]$/.test(id)) {
    // minor -> habits
    const habs = tree.habits[id] || [];
    habs.forEach(h => ids.push(h.id));
  }
  return ids;
}

function showModal(mode, type, item, isPrivateMode = false) {
  return new Promise((resolve, reject) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = '';
    const bg = document.createElement('div');
    bg.className = 'edit-modal-bg';
    const modal = document.createElement('div');
    modal.className = 'edit-modal';
    const title = document.createElement('h3');
    title.className = 'edit-modal-title';
    title.textContent = mode === 'add' ? '追加' : mode === 'edit' ? '編集' : '削除';
    // parent id display: for add, we expect item.parentId; for edit, parentMandalaId
    let parentId = null;
    if (mode === 'add' && item?.parentId) parentId = item.parentId;
    else if (mode !== 'add' && item?.parentMandalaId && item.parentMandalaId !== item.id) parentId = item.parentMandalaId;
    if (parentId) {
      const parentRow = document.createElement('div');
      parentRow.className = 'edit-modal-row';
      const parentLabel = document.createElement('label');
      parentLabel.textContent = '親ID';
      const parentVal = document.createElement('div');
      parentVal.className = 'edit-modal-id';
      parentVal.textContent = parentId;
      parentRow.appendChild(parentLabel);
      parentRow.appendChild(parentVal);
      modal.appendChild(parentRow);
    }

    const idRow = document.createElement('div');
    idRow.className = 'edit-modal-row';
    const idLabel = document.createElement('label');
    idLabel.textContent = 'ID';
      const idInput = document.createElement('input');
      idInput.className = 'edit-modal-input edit-modal-id';
      idInput.id = 'modal-id-input';
      idInput.name = 'id';
      idLabel.setAttribute('for', idInput.id);
    idInput.value = item?.id || '';
    if (mode === 'edit' || mode === 'delete') idInput.disabled = true;
    idRow.appendChild(idLabel);
    idRow.appendChild(idInput);
    const titleRow = document.createElement('div');
    titleRow.className = 'edit-modal-row';
    const titleLabel = document.createElement('label');
    titleLabel.textContent = 'タイトル';
    titleLabel.setAttribute('for','modal-title-input');
    
    // タイトル入力フィールド（編集時のプライベートモード対応）
    let isPasswordMode = false;
    // 編集モード且つプライベートモードがONで、且つ項目がプライベートの場合、デフォルトで非表示
    if (mode === 'edit' && isPrivateMode && item?.isPrivate) {
      isPasswordMode = true;
    }
    
    const titleInputContainer = document.createElement('div');
    titleInputContainer.style.display = 'flex';
    titleInputContainer.style.gap = '0.5rem';
    titleInputContainer.style.alignItems = 'center';
    
    const titleInput = document.createElement('input');
    titleInput.className = 'edit-modal-input';
    titleInput.id = 'modal-title-input';
    titleInput.name = 'title';
    titleInput.type = isPasswordMode ? 'password' : 'text';
    titleInput.value = item?.title || item?.text || '';
    titleInput.style.flex = '1';
    
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = '👁';
    toggleBtn.style.padding = '0.5rem';
    toggleBtn.style.background = '#ecf0f1';
    toggleBtn.style.border = '1px solid #bdc3c7';
    toggleBtn.style.borderRadius = '4px';
    toggleBtn.style.cursor = 'pointer';
    toggleBtn.style.fontSize = '1.2rem';
    toggleBtn.style.opacity = isPasswordMode ? '0.5' : '1';
    
    // 編集モードの全項目タイプで表示/非表示ボタンを表示（ただし、自分のチャート表示時のみ）
    if (mode === 'edit') {
      if (_isOwnChart) {
        toggleBtn.onclick = (e) => {
          e.preventDefault();
          isPasswordMode = !isPasswordMode;
          titleInput.type = isPasswordMode ? 'password' : 'text';
          toggleBtn.style.opacity = isPasswordMode ? '0.5' : '1';
        };
        titleInputContainer.appendChild(titleInput);
        titleInputContainer.appendChild(toggleBtn);
      } else {
        // 共有相手表示時は表示/非表示ボタンを非表示
        toggleBtn.style.display = 'none';
        titleInputContainer.appendChild(titleInput);
      }
      titleRow.appendChild(titleLabel);
      titleRow.appendChild(titleInputContainer);
    } else {
      titleRow.appendChild(titleLabel);
      titleRow.appendChild(titleInput);
    }
    
    const trackerRow = document.createElement('div');
    trackerRow.className = 'edit-modal-row';
    const trackerLabel = document.createElement('label');
    trackerLabel.textContent = 'トラッカー項目';
    trackerLabel.setAttribute('for','modal-tracker-input');
    const trackerInput = document.createElement('input');
    trackerInput.type = 'checkbox';
    trackerInput.id = 'modal-tracker-input';
    trackerInput.name = 'trackerFlag';
    // 習慣項目追加時はデフォルトでチェック
    if (mode === 'add' && type === 'habit') {
      trackerInput.checked = true;
    } else {
      trackerInput.checked = !!item?.trackerFlag;
    }
    trackerRow.appendChild(trackerLabel);
    trackerRow.appendChild(trackerInput);
    const actions = document.createElement('div');
    actions.className = 'edit-modal-actions';
    const saveBtn = document.createElement('button');
    saveBtn.className = 'edit-modal-save';
    saveBtn.textContent = '保存';
  
  
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'edit-modal-cancel';
    cancelBtn.textContent = 'キャンセル';
    actions.appendChild(saveBtn);
    actions.appendChild(cancelBtn);
    modal.appendChild(title);
    modal.appendChild(idRow);
    modal.appendChild(titleRow);
    if (type === 'habit') modal.appendChild(trackerRow);
    modal.appendChild(actions);
    bg.appendChild(modal);
    root.appendChild(bg);

    cancelBtn.onclick = () => {
      console.log('[showModal] cancelled (mode=' + mode + ', type=' + type + ')');
      root.innerHTML = '';
      resolve(null);
    };
    saveBtn.onclick = () => {
      console.log('[showModal] save btn clicked (mode=' + mode + ', type=' + type + ')');
      const idVal = idInput.value.trim();
      const titleVal = titleInput.value.trim();
      const trackerVal = trackerInput.checked;
      if (!idVal) { alert('IDを入力してください'); return; }
      const patterns = {
        major: /^0-0$/,
        middle: /^[1-8]-0$/,
        minor: /^[1-8]-[1-8]$/,
        habit: /^[1-8]-[1-8]-\d+$/
      };
      if (mode === 'add' && patterns[type] && !patterns[type].test(idVal)) { alert('IDの形式が正しくありません'); return; }
      if (mode === 'add' && mChartCache.some(i => i.id === idVal)) { alert('そのIDは既に存在します'); return; }
      const result = { id: idVal, title: titleVal, trackerFlag: trackerVal };
      root.innerHTML = '';
      console.log('[showModal] resolved', result);
      resolve(result);
    };
  });
}

// show custom context menu for item
function showContextMenuFor(e, type, item) {
  e.preventDefault();
  console.log('[showContextMenuFor] type=', type, 'item=', item);
  const menu = document.getElementById('context-menu');
  if (!menu) return;
  // Build menu
  menu.innerHTML = '';
  // Add clear labeled options depending on node type.
  if (type === 'major') {
    const addMiddle = document.createElement('div');
    addMiddle.textContent = '中項目を追加';
    addMiddle.className = 'context-menu-item';
    addMiddle.onclick = (ev) => { menu.style.display = 'none'; console.log('[context] addMiddle clicked for', item); openEditModal('add', 'middle', item); };
    menu.appendChild(addMiddle);
  }

  if (type === 'middle') {
    const addMinor = document.createElement('div');
    addMinor.textContent = '小項目を追加';
    addMinor.className = 'context-menu-item';
    addMinor.onclick = (ev) => { menu.style.display = 'none'; console.log('[context] addMinor clicked for middle', item); openEditModal('add', 'minor', item); };
    menu.appendChild(addMinor);
  }

  if (type === 'minor') {
    // When right-clicking a minor, allow adding another minor sibling (prefers next index after selected) and also adding a habit
    const addSiblingMinor = document.createElement('div');
    addSiblingMinor.textContent = '小項目を追加';
    addSiblingMinor.className = 'context-menu-item';
    // Pass the selected minor as context so suggested-id logic can prefer next index
    addSiblingMinor.onclick = (ev) => {
      menu.style.display = 'none';
      // pass parent as the middle id but include a hint of the selected minor so suggested id prefers +1
      const parentMiddleId = item.id.split('-')[0] + '-0';
      console.log('[context] addSiblingMinor clicked for', item, 'parentMiddleId=', parentMiddleId);
      openEditModal('add', 'minor', { id: parentMiddleId, hintSelected: item.id });
    };
    menu.appendChild(addSiblingMinor);

    const addHabit = document.createElement('div');
    addHabit.textContent = '習慣項目を追加';
    addHabit.className = 'context-menu-item';
    addHabit.onclick = (ev) => { menu.style.display = 'none'; console.log('[context] addHabit clicked for', item); openEditModal('add', 'habit', item); };
    menu.appendChild(addHabit);
  }
  const delOpt = document.createElement('div');
  delOpt.textContent = '削除';
  delOpt.className = 'context-menu-item';
  delOpt.onclick = (ev) => { menu.style.display = 'none'; console.log('[context] delete clicked for', item); openEditModal('delete', type, item); };
  menu.appendChild(delOpt);
  // position
  menu.style.left = (e.pageX + 2) + 'px';
  menu.style.top = (e.pageY + 2) + 'px';
  menu.style.display = 'block';
}

// Hide context menu on click outside or ESC
document.addEventListener('click', (ev) => {
  const menu = document.getElementById('context-menu');
  if (menu) menu.style.display = 'none';
});
window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { const menu = document.getElementById('context-menu'); if (menu) menu.style.display = 'none'; } });
window.addEventListener('scroll', () => { const menu = document.getElementById('context-menu'); if (menu) menu.style.display = 'none'; });

// logCSSValues() removed - no longer needed for text-based tree rendering

// Filter-related functions
function initializeFilterButtons() {
  const collapseAllBtn = document.getElementById('collapseAllBtn');
  const expandToMiddleBtn = document.getElementById('expandToMiddleBtn');
  const showTrackerOnlyBtn = document.getElementById('showTrackerOnlyBtn');
  const resetFilterBtn = document.getElementById('resetFilterBtn');
  
  if (collapseAllBtn) {
    collapseAllBtn.addEventListener('click', () => {
      filterMode = 'all';
      Object.keys(expandedState).forEach(key => { expandedState[key] = false; });
      updateFilterButtons();
      applyDisplayState();
    });
  }
  
  if (expandToMiddleBtn) {
    expandToMiddleBtn.addEventListener('click', () => {
      filterMode = 'all';
      // Collapse all minors and habits, keep middles expanded
      Object.keys(expandedState).forEach(key => { 
        if (key.includes('-0')) {
          expandedState[key] = true; // Middle items (X-0)
        } else {
          expandedState[key] = false; // Minor items (X-Y)
        }
      });
      updateFilterButtons();
      applyDisplayState();
    });
  }
  
  if (showTrackerOnlyBtn) {
    showTrackerOnlyBtn.addEventListener('click', () => {
      filterMode = 'tracker-only';
      applyTrackerFilter();
      updateFilterButtons();
    });
  }
  
  if (resetFilterBtn) {
    resetFilterBtn.addEventListener('click', () => {
      filterMode = 'all';
      Object.keys(expandedState).forEach(key => { expandedState[key] = true; });
      updateFilterButtons();
      applyDisplayState();
    });
  }
}

function updateFilterButtons() {
  const collapseAllBtn = document.getElementById('collapseAllBtn');
  const expandToMiddleBtn = document.getElementById('expandToMiddleBtn');
  const showTrackerOnlyBtn = document.getElementById('showTrackerOnlyBtn');
  const resetFilterBtn = document.getElementById('resetFilterBtn');
  
  [collapseAllBtn, expandToMiddleBtn, showTrackerOnlyBtn, resetFilterBtn].forEach(btn => {
    if (btn) btn.classList.remove('active');
  });
  
  if (filterMode === 'all' && Object.values(expandedState).every(v => v === false)) {
    if (collapseAllBtn) collapseAllBtn.classList.add('active');
  } else if (filterMode === 'all' && Object.keys(expandedState).every(key => {
    return key.includes('-0') ? expandedState[key] === true : expandedState[key] === false;
  })) {
    if (expandToMiddleBtn) expandToMiddleBtn.classList.add('active');
  } else if (filterMode === 'tracker-only') {
    if (showTrackerOnlyBtn) showTrackerOnlyBtn.classList.add('active');
  }
}

// Apply the expanded state to the DOM
function applyDisplayState() {
  const container = document.getElementById('chart-tree-container');
  if (!container) return;
  
  // Reset all display styles first to clear any previous filters
  const allLis = container.querySelectorAll('li');
  allLis.forEach(li => {
    li.style.display = '';
  });
  
  // Update all toggle buttons and visibility
  Object.keys(expandedState).forEach(id => {
    const isExpanded = expandedState[id];
    
    // Update toggle button text
    const btn = container.querySelector(`button[data-id="${id}"]`);
    if (btn) {
      btn.textContent = isExpanded ? '−' : '+';
    }
    
    // Update visibility of children
    const itemLi = container.querySelector(`li[data-id="${id}"]`);
    if (itemLi) {
      const childUl = itemLi.querySelector(':scope > ul');
      if (childUl) {
        const childLis = childUl.querySelectorAll(':scope > li');
        childLis.forEach(childLi => {
          childLi.style.display = isExpanded ? 'block' : 'none';
        });
      }
    }
  });
}

function applyTrackerFilter() {
  const container = document.getElementById('chart-tree-container');
  if (!container) return;
  
  const allLis = container.querySelectorAll('li');
  
  // Reset all display states first
  allLis.forEach(li => {
    li.style.display = '';
  });
  
  // First pass: hide/show minor and habit items based on tracker status
  allLis.forEach(li => {
    const itemType = li.className;
    
    if (itemType.includes('tree-minor') || itemType.includes('tree-habit')) {
      const isTracker = li.querySelector('.tree-item-wrapper.tracker-target') !== null;
      li.style.display = isTracker ? 'block' : 'none';
    }
  });
  
  // Second pass: hide/show middle items based on visible tracker children
  allLis.forEach(li => {
    const itemType = li.className;
    
    if (itemType.includes('tree-middle')) {
      // Check if this middle has any visible tracker children (minor or habit)
      const childUl = li.querySelector(':scope > ul');
      if (childUl) {
        const visibleTrackerChildren = Array.from(childUl.querySelectorAll(':scope > li')).some(child => {
          if (child.style.display === 'none') return false; // Already hidden
          
          // Check if child is a minor or habit with tracker
          if (child.className.includes('tree-minor') || child.className.includes('tree-habit')) {
            return child.querySelector('.tree-item-wrapper.tracker-target') !== null;
          }
          
          return false;
        });
        
        li.style.display = visibleTrackerChildren ? 'block' : 'none';
      } else {
        li.style.display = 'none';
      }
    }
  });
}

async function main() {
  await initializeFirebase();
  
  // load header（先にヘッダーを読み込む）
  await HeaderLoader.loadHeader('#header-placeholder');
  
  // 認証・UI初期化（adminリンク・ユーザー表示も一元管理）
  await initializeAuth((message, data) => {
    console.log('[chart-tree] AuthManager:', message, data);
  });
  
  // Load share-modal CSS
  if (!document.querySelector('link[href="/common/share-modal.css"]')) {
    const cssLink = document.createElement('link');
    cssLink.rel = 'stylesheet';
    cssLink.href = '/common/share-modal.css';
    document.head.appendChild(cssLink);
  }
  
  // Load share-modal HTML
  try {
    const shareModalPlaceholder = document.getElementById('shareModal-placeholder');
    if (shareModalPlaceholder) {
      const response = await fetch('/common/share-modal.html');
      if (response.ok) {
        let html = await response.text();
        // Remove the link tag from the fetched HTML since we load CSS separately
        html = html.replace(/<link[^>]*share-modal\.css[^>]*>/i, '');
        shareModalPlaceholder.innerHTML = html;
      }
    }
  } catch (e) {
    console.error('Failed to load share-modal.html:', e);
  }
  
  // Setup private mode toggle
  const privateModeToggle = document.getElementById('privateModeToggle');
  const privateModeStatus = document.getElementById('privateModeStatus');
  if (privateModeToggle) {
    // デフォルトでプライベートモードONで初期化
    privateModeToggle.classList.add('active');
    privateModeToggle.style.opacity = '0.7';
    if (privateModeStatus) {
      privateModeStatus.textContent = 'ON';
    }
    
    privateModeToggle.addEventListener('click', () => {
      // Prevent toggling when viewing shared data
      if (!_isOwnChart) {
        return;
      }
      
      _privateMode = !_privateMode;
      const toggleBtn = privateModeToggle;
      if (_privateMode) {
        toggleBtn.classList.add('active');
        toggleBtn.style.opacity = '0.7';
        if (privateModeStatus) {
          privateModeStatus.textContent = 'ON';
        }
      } else {
        toggleBtn.classList.remove('active');
        toggleBtn.style.opacity = '1';
        if (privateModeStatus) {
          privateModeStatus.textContent = 'OFF';
        }
      }
      // Re-render tree
      const items = mChartCache;
      const tree = buildHierarchy(items);
      renderTree(tree);
      
      // Reload backlog with new private mode state
      loadBacklog();
    });
  }
  
  // OLD LISTENER REMOVED - Chart data loading moved to onAuthStateChange below
  // This old window.onAuthStateChanged was causing conflicts with admin links management
  // All auth handling is now unified in the onAuthStateChange callback
  
  // Callback for user switcher dropdown
  window.onUserSwitched = async function(newViewingUid) {
    _currentViewingUid = newViewingUid;
    const viewingUid = newViewingUid || _uid;
    _isOwnChart = (viewingUid === _uid);
    
    // Update private mode toggle visibility and disabled state
    const privateModeToggle = document.getElementById('privateModeToggle');
    if (privateModeToggle) {
      if (!_isOwnChart) {
        // 他のユーザーの情報を表示している場合は非表示にする
        privateModeToggle.style.display = 'none';
        privateModeToggle.disabled = true;
      } else {
        // 自分の情報に戻したら再度表示する
        privateModeToggle.style.display = '';
        privateModeToggle.disabled = false;
      }
    }
    
    const items = await fetchMChartItems(viewingUid);
    const tree = buildHierarchy(items);
    currentTree = tree;
    renderTree(tree);
  };

  // Setup auth state change listener - unified handling for all auth-related UI and data loading
  onAuthStateChange(async (authInfo) => {
    console.log('[chart-tree] onAuthStateChange:', authInfo);
    
    const logoutBtn = document.getElementById('logout-btn');
    const userStatusEl = document.getElementById('user-status');
    
    if (authInfo && authInfo.type === 'authorized') {
      // ユーザーがログイン状態
      const user = authInfo.user;
      
      // Set global variables for share-utils
      _uid = user.uid;
      _auth = window.firebaseAuth;
      _db = window.db;
      
      if (logoutBtn) logoutBtn.style.display = 'block';
      
      // ユーザー情報を表示
      if (userStatusEl) {
        let statusText = authInfo.displayName || 'ユーザー';
        if (authInfo.rolesDisplayStr) {
          statusText += ` (${authInfo.rolesDisplayStr})`;
        } else if (authInfo.rolesStr) {
          statusText += ` (${authInfo.rolesStr})`;
        }
        userStatusEl.textContent = statusText;
        console.log('[chart-tree] Updated user status:', statusText);
      }
      
      // Initialize share feature
      try {
        await shareInitUserSwitcher(_uid, _db, 'userSwitcherSelect');
        await shareRegisterGlobalFunctions(_uid, _db, _auth, getChartDataCallback);
      } catch (e) {
        console.warn('[chart-tree] Share feature initialization failed:', e);
      }
      
      // Load and display chart
      try {
        // Check if viewing own chart
        const urlParams = new URLSearchParams(window.location.search);
        const viewingUid = urlParams.get('uid') || user.uid;
        _isOwnChart = (viewingUid === user.uid);
        
        // Hide private mode toggle if not own chart
        if (privateModeToggle && !_isOwnChart) {
          privateModeToggle.style.display = 'none';
        }
        
        const items = await fetchMChartItems(viewingUid);
        const tree = buildHierarchy(items);
        
        // Check if items are empty
        const emptyFtaWarning = document.getElementById('emptyFtaWarning');
        if (items.length === 0) {
          console.log('No FTA items found, showing warning');
          if (emptyFtaWarning) {
            emptyFtaWarning.innerHTML = `
              <div class="warning-box" style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 1rem; margin-bottom: 1rem;">
                <div style="color: #856404; font-weight: bold; margin-bottom: 0.5rem;">
                  ⚠️ 自分FTAの項目がまだ登録されていません
                </div>
                <div style="color: #856404; margin-bottom: 1rem;">
                  自分FTAページで目標や習慣を追加してください。
                </div>
                <a href="./jibunfta.html" style="display: inline-block; background-color: #ffc107; color: #000; padding: 0.5rem 1rem; border-radius: 4px; text-decoration: none; font-weight: bold;">
                  🎯 自分FTAページに戻る
                </a>
              </div>
            `;
            emptyFtaWarning.style.display = 'block';
          }
          const chartTreeContainer = document.getElementById('chart-tree-container');
          if (chartTreeContainer) {
            chartTreeContainer.style.display = 'none';
          }
          const backlogSection = document.getElementById('backlog-section');
          if (backlogSection) {
            backlogSection.style.display = 'none';
          }
        } else {
          if (emptyFtaWarning) {
            emptyFtaWarning.style.display = 'none';
          }
          const chartTreeContainer = document.getElementById('chart-tree-container');
          if (chartTreeContainer) {
            chartTreeContainer.style.display = '';
          }
          const backlogSection = document.getElementById('backlog-section');
          if (backlogSection) {
            backlogSection.style.display = '';
          }
          
          currentTree = tree;
          renderTree(tree);
          loadBacklog();
          
          // Initialize filter buttons
          initializeFilterButtons();
          
          // Setup share feature handlers
          const shareButton = document.getElementById('shareButton');
          if (shareButton) {
            shareButton.addEventListener('click', () => shareOpenShareModal(_uid, _db));
          }

          // Expose close share modal globally
          window.closeShareModal = shareCloseShareModal;
        }
      } catch (e) {
        console.warn('[chart-tree] Chart loading failed:', e);
      }
      
      // Admin links管理（auth-managerはこれを既に設定しているはずだが、念のため確認）
      const adminApprovalsLink = document.getElementById('admin-approvals-link');
      const adminMatchingLink = document.getElementById('admin-matching-link');
      if (authInfo.roles && authInfo.roles.includes('admin')) {
        if (adminApprovalsLink) {
          adminApprovalsLink.style.display = '';
          console.log('[chart-tree] admin-approvals-link displayed');
        }
        if (adminMatchingLink) {
          adminMatchingLink.style.display = '';
          console.log('[chart-tree] admin-matching-link displayed');
        }
      } else {
        if (adminApprovalsLink) {
          adminApprovalsLink.style.display = 'none';
        }
        if (adminMatchingLink) {
          adminMatchingLink.style.display = 'none';
        }
      }
    } else {
      // ユーザーがログアウト状態
      if (logoutBtn) logoutBtn.style.display = 'none';
      if (userStatusEl) {
        userStatusEl.textContent = '';
      }
      // Redirect to index if not logged in
      sessionStorage.setItem('auth_return_url', window.location.href);
      setTimeout(() => {
        window.location.href = '../index.html';
      }, 500);
    }
  });
}

main();
