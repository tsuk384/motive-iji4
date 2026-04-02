// tracker-ui.js — UI helper functions for the tracker page (modals / icons / row toggles)

// Initialize the icon selector area using provided icon list
export function initIconSelector(availableIcons) {
  const iconSelector = document.getElementById('iconSelector');
  if (!iconSelector) return;
  iconSelector.innerHTML = '';
  availableIcons.forEach(icon => {
    const iconBtn = document.createElement('button');
    iconBtn.className = 'icon-btn';
    iconBtn.textContent = icon;
    iconBtn.type = 'button';
    iconBtn.onclick = () => {
      // 既存の選択を解除
      iconSelector.querySelectorAll('.icon-btn').forEach(btn => btn.classList.remove('selected'));
      // 新しい選択を設定
      iconBtn.classList.add('selected');
      const input = document.getElementById('itemIcon');
      if (input) input.value = icon;
    };
    iconSelector.appendChild(iconBtn);
  });
}

// (data mutation helpers like addExecutionItem remain in tracker.js for now)

export function openModal(parentId) {
  const elParent = document.getElementById('modalParentId');
  if (elParent) elParent.value = parentId;
  const titleEl = document.getElementById('newDetailTitle');
  if (titleEl) titleEl.value = '';
  const iconInput = document.getElementById('itemIcon');
  if (iconInput) iconInput.value = '';
  const trackerCheckbox = document.getElementById('trackerTargetCheckbox');
  if (trackerCheckbox) trackerCheckbox.checked = true;
  const modal = document.getElementById('modal');
  if (modal) modal.style.display = 'flex';
}

export function closeModal() {
  const modal = document.getElementById('modal');
  if (modal) modal.style.display = 'none';
}

export function toggleExecutionItems(smallId, toggleCell) {
  const rows = document.querySelectorAll(`tr.execution-item-row[data-parent-id='${smallId}']`);
  const isHidden = rows.length > 0 && rows[0].style.display === 'none';
  rows.forEach(row => row.style.display = isHidden ? '' : 'none');
  toggleCell.textContent = (isHidden ? '－ ' : '＋ ') + toggleCell.textContent.slice(2);
}

export function closeThresholdModal() {
  const el = document.getElementById('thresholdModal');
  if (el) el.style.display = 'none';
}
