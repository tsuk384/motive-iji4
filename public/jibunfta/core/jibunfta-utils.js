// ユーティリティ関数
import { idMap, createJibunftaIdMap } from './jibunfta-constants.js';

export function logToScreen(message, data = '') {
  // const logOutput = document.getElementById('logOutput');
  // if (logOutput) {
  //   const timestamp = new Date().toLocaleTimeString();
  //   logOutput.textContent += `[${timestamp}] ${message} ${data}\n`;
  //   logOutput.scrollTop = logOutput.scrollHeight;
  // }
  console.log(message, data);
}

// Utility: truncate text
export function formatCellText(text, maxLength = 30) {
  if (!text) return '';
  if (text.length > maxLength) text = text.substring(0, maxLength);
  return text;
}

// Adjust font size based on element dimensions (placeholder; keep original logic simple)
export function adjustFontSizeForCell(el) {
  if (!el) return;
  // Basic size adjust: if text longer than 20, make font smaller
  const text = el.textContent || '';
  if (text.length > 20) {
    el.style.fontSize = '0.8rem';
  } else {
    el.style.fontSize = '';
  }
}

// Parent id function
export function getParentId(r, c) {
  const matrix = Array.isArray(idMap) ? idMap : createJibunftaIdMap();
  const cellId = matrix[r] ? matrix[r][c] : undefined;
  if (cellId === '0-0') return '-';
  if (cellId && cellId.endsWith('-0') && cellId !== '0-0') return '0-0';
  if (cellId && cellId.includes('-')) {
    const parts = cellId.split('-');
    const majorNum = parts[0];
    const minorNum = parts[1];
    if (minorNum !== '0') return `${majorNum}-0`;
  }
  return '';
}

// CSV line parser function (supports double quotes)
export function parseCSVLine(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // Escaped double quote
        current += '"';
        i++;
      } else {
        // Quote toggle
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      // Field separator
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  
  // Add last field
  cells.push(current);
  
  return cells;
}

// Loading overlay functions
export function showImportLoadingOverlay() {
  const overlay = document.getElementById('importLoadingOverlay');
  if (overlay) {
    overlay.style.display = 'flex';
    // Reset progress bar
    updateImportProgress(0, 100);
    // Disable all buttons and interactive elements
    const buttons = document.querySelectorAll('button, input, select');
    buttons.forEach(btn => {
      btn.disabled = true;
      btn.style.opacity = '0.6';
      btn.style.cursor = 'not-allowed';
    });
  }
}

export function hideImportLoadingOverlay() {
  const overlay = document.getElementById('importLoadingOverlay');
  if (overlay) {
    overlay.style.display = 'none';
    // Re-enable all buttons and interactive elements
    const buttons = document.querySelectorAll('button, input, select');
    buttons.forEach(btn => {
      btn.disabled = false;
      btn.style.opacity = '';
      btn.style.cursor = '';
    });
  }
}

export function updateImportProgress(current, total) {
  const progressFill = document.getElementById('importProgressFill');
  const progressText = document.getElementById('importProgressText');
  
  if (progressFill && progressText) {
    const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
    progressFill.style.width = percentage + '%';
    // Update text more reliably
    progressText.textContent = percentage + '%';
    progressText.innerText = percentage + '%';
    progressText.innerHTML = percentage + '%';
    // Set as attribute too
    progressText.setAttribute('data-progress', percentage);
    console.log(`📊 進捗: ${percentage}% (${current}/${total})`);
  }
}
