// habit-calendar.js: 習慣カレンダーヒートマップ表示（全習慣一覧）
export function renderHabitCalendar(containerId, mChartItems, trackingData, privateMode = true) {
  const container = document.getElementById(containerId);
  if (!container) return;
  
  // スマホ判定（768px以下）
  const isMobile = window.innerWidth <= 768;
  
  container.innerHTML = '';
  
  // 表示用の習慣リストを取得（trackerFlagがtrueで、有効なIDを持つもの）
  // プライベートフィルタリングも適用
  const trackedHabits = mChartItems.filter(i =>
    i.trackerFlag === true &&
    i.type !== '実施項目' &&
    i.id &&
    i.id !== 'undefined' &&
    typeof i.id === 'string' &&
    i.id.trim() !== '' &&
    !(i.isPrivate && privateMode)
  );
  
  if (trackedHabits.length === 0) {
    container.innerHTML = '<p style="color: #999; text-align: center; padding: 2rem;">トラッキング対象の習慣がありません</p>';
    return;
  }
  
  // 月選択コントロール
  const now = new Date();
  const currentMonth = localStorage.getItem('habitCalendarMonth') 
    ? new Date(localStorage.getItem('habitCalendarMonth'))
    : now;
  
  const monthControlDiv = document.createElement('div');
  monthControlDiv.style.marginBottom = '1.5rem';
  monthControlDiv.style.display = 'flex';
  monthControlDiv.style.alignItems = 'center';
  monthControlDiv.style.gap = '1rem';
  monthControlDiv.style.justifyContent = 'center';
  
  const prevBtn = document.createElement('button');
  prevBtn.textContent = '← 前月';
  prevBtn.style.padding = isMobile ? '0.6rem 0.8rem' : '0.5rem 1rem';
  prevBtn.style.borderRadius = '4px';
  prevBtn.style.border = 'none';
  prevBtn.style.backgroundColor = '#3498db';
  prevBtn.style.color = 'white';
  prevBtn.style.cursor = 'pointer';
  prevBtn.style.fontSize = isMobile ? '0.85rem' : '0.9rem';
  prevBtn.addEventListener('click', () => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(newDate.getMonth() - 1);
    localStorage.setItem('habitCalendarMonth', newDate.toISOString());
    renderHabitCalendar(containerId, mChartItems, trackingData, privateMode);
  });
  
  const monthDisplay = document.createElement('div');
  monthDisplay.style.fontWeight = 'bold';
  monthDisplay.style.fontSize = isMobile ? '0.95rem' : '1.1rem';
  monthDisplay.style.minWidth = isMobile ? '120px' : '150px';
  monthDisplay.style.textAlign = 'center';
  monthDisplay.style.color = '#2c3e50';
  monthDisplay.textContent = `${currentMonth.getFullYear()}年 ${currentMonth.getMonth() + 1}月`;
  
  const nextBtn = document.createElement('button');
  nextBtn.textContent = '次月 →';
  nextBtn.style.padding = isMobile ? '0.6rem 0.8rem' : '0.5rem 1rem';
  nextBtn.style.borderRadius = '4px';
  nextBtn.style.border = 'none';
  nextBtn.style.backgroundColor = '#3498db';
  nextBtn.style.color = 'white';
  nextBtn.style.cursor = 'pointer';
  nextBtn.style.fontSize = isMobile ? '0.85rem' : '0.9rem';
  nextBtn.addEventListener('click', () => {
    const newDate = new Date(currentMonth);
    newDate.setMonth(newDate.getMonth() + 1);
    localStorage.setItem('habitCalendarMonth', newDate.toISOString());
    renderHabitCalendar(containerId, mChartItems, trackingData, privateMode);
  });
  
  const todayBtn = document.createElement('button');
  todayBtn.textContent = '今月';
  todayBtn.style.padding = isMobile ? '0.6rem 0.8rem' : '0.5rem 1rem';
  todayBtn.style.borderRadius = '4px';
  todayBtn.style.border = 'none';
  todayBtn.style.backgroundColor = '#27ae60';
  todayBtn.style.color = 'white';
  todayBtn.style.cursor = 'pointer';
  todayBtn.style.fontSize = isMobile ? '0.85rem' : '0.9rem';
  todayBtn.addEventListener('click', () => {
    localStorage.removeItem('habitCalendarMonth');
    renderHabitCalendar(containerId, mChartItems, trackingData, privateMode);
  });
  
  monthControlDiv.appendChild(prevBtn);
  monthControlDiv.appendChild(monthDisplay);
  monthControlDiv.appendChild(nextBtn);
  monthControlDiv.appendChild(todayBtn);
  container.appendChild(monthControlDiv);
  
  // 全習慣のカレンダーを3列グリッドで表示（レスポンシブ対応）
  const allHabitsDiv = document.createElement('div');
  allHabitsDiv.style.display = 'grid';
  allHabitsDiv.style.gridTemplateColumns = isMobile ? '1fr' : 'repeat(auto-fit, minmax(280px, 1fr))';
  allHabitsDiv.style.gap = '1.5rem';
  allHabitsDiv.style.padding = isMobile ? '0 0.5rem' : '0';
  
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  
  trackedHabits.forEach(habit => {
    const habitSection = createHabitCalendarSection(habit, trackingData[habit.id] || {}, year, month, isMobile);
    allHabitsDiv.appendChild(habitSection);
  });
  
  container.appendChild(allHabitsDiv);
}

// 個別の習慣カレンダーセクションを作成
function createHabitCalendarSection(habit, habitData, year, month, isMobile = false) {
  const sectionDiv = document.createElement('div');
  sectionDiv.style.padding = '0.75rem';
  sectionDiv.style.backgroundColor = '#f8f9fa';
  sectionDiv.style.borderRadius = '8px';
  sectionDiv.style.border = '1px solid #e0e0e0';
  sectionDiv.style.display = 'flex';
  sectionDiv.style.flexDirection = 'column';
  sectionDiv.style.gap = '0.5rem';
  
  // 習慣タイトルと統計情報のヘッダー
  const headerDiv = document.createElement('div');
  headerDiv.style.display = 'flex';
  headerDiv.style.justifyContent = 'space-between';
  headerDiv.style.alignItems = 'flex-start';
  headerDiv.style.gap = '0.5rem';
  
  const titleDiv = document.createElement('div');
  titleDiv.style.fontWeight = 'bold';
  titleDiv.style.fontSize = isMobile ? '0.8rem' : '0.85rem';
  titleDiv.style.color = '#2c3e50';
  titleDiv.style.flex = '1';
  titleDiv.style.wordBreak = 'break-word';
  
  const icon = habit.icon ? `${habit.icon} ` : '📌 ';
  titleDiv.textContent = icon + (habit.title || 'タイトルなし');
  
  // 統計情報
  const stats = calculateHabitStats(habitData, year, month);
  const statsDiv = document.createElement('div');
  statsDiv.style.display = 'flex';
  statsDiv.style.gap = isMobile ? '0.3rem' : '0.5rem';
  statsDiv.style.fontSize = isMobile ? '0.65rem' : '0.7rem';
  statsDiv.style.color = '#555';
  statsDiv.style.whiteSpace = isMobile ? 'wrap' : 'nowrap';
  statsDiv.style.flexWrap = 'wrap';
  
  const statHTML = `
    <span style="color: #4caf50;">✓${stats.successCount}</span>
    <span style="color: #ffeb3b;">△${stats.partialCount}</span>
    <span style="color: #f44336;">✕${stats.failureCount}</span>
    <span style="color: #3498db; font-weight: bold;">${stats.successRate}%</span>
  `;
  statsDiv.innerHTML = statHTML;
  
  headerDiv.appendChild(titleDiv);
  headerDiv.appendChild(statsDiv);
  sectionDiv.appendChild(headerDiv);
  
  // カレンダーグリッド（小さいサイズ）
  const calendarDiv = document.createElement('div');
  calendarDiv.style.display = 'grid';
  calendarDiv.style.gridTemplateColumns = 'repeat(7, 1fr)';
  calendarDiv.style.gap = '1px';
  calendarDiv.style.padding = '0.25rem';
  calendarDiv.style.backgroundColor = 'white';
  calendarDiv.style.borderRadius = '4px';
  
  // カレンダーのヘッダー（曜日）
  const dayNames = ['日', '月', '火', '水', '木', '金', '土'];
  dayNames.forEach(day => {
    const dayHeader = document.createElement('div');
    dayHeader.textContent = day;
    dayHeader.style.fontWeight = 'bold';
    dayHeader.style.textAlign = 'center';
    dayHeader.style.fontSize = '0.55rem';
    dayHeader.style.color = '#666';
    dayHeader.style.height = '16px';
    dayHeader.style.display = 'flex';
    dayHeader.style.alignItems = 'center';
    dayHeader.style.justifyContent = 'center';
    calendarDiv.appendChild(dayHeader);
  });
  
  // 月の日数を計算
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startingDayOfWeek = firstDay.getDay();
  
  // 空のセルを追加（月初までの日数分）
  for (let i = 0; i < startingDayOfWeek; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.style.backgroundColor = '#f5f5f5';
    emptyCell.style.borderRadius = '1px';
    emptyCell.style.height = '16px';
    calendarDiv.appendChild(emptyCell);
  }
  
  // 各日付のセルを追加
  // 日本時間（JST: UTC+9）で今日の日付を取得
  const now = new Date();
  const jstTime = now.getTime() + (9 * 60 * 60 * 1000);
  const jstDate = new Date(jstTime);
  const jstYear = jstDate.getUTCFullYear();
  const jstMonth = jstDate.getUTCMonth();
  const jstDay = jstDate.getUTCDate();
  const todayString = `${jstYear}-${String(jstMonth + 1).padStart(2, '0')}-${String(jstDay).padStart(2, '0')}`;
  
  for (let day = 1; day <= daysInMonth; day++) {
    // ローカルタイムベースで日付文字列を生成（UTC変換を避ける）
    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const value = habitData[dateString];
    
    const dayCell = document.createElement('div');
    dayCell.style.aspect = '1';
    dayCell.style.display = 'flex';
    dayCell.style.alignItems = 'center';
    dayCell.style.justifyContent = 'center';
    dayCell.style.borderRadius = '2px';
    dayCell.style.fontWeight = 'bold';
    dayCell.style.cursor = 'pointer';
    dayCell.style.transition = 'all 0.1s ease';
    dayCell.style.border = '1px solid transparent';
    dayCell.style.fontSize = isMobile ? '0.35rem' : '0.45rem';
    dayCell.style.minHeight = isMobile ? '18px' : '16px';
    dayCell.style.minWidth = isMobile ? '18px' : '16px';
    
    // 背景色を決定
    let backgroundColor = '#ffffff';
    let textColor = '#999';
    let displayText = '';
    
    if (habit.aggregationType === 'symbols') {
      if (value === '〇') {
        backgroundColor = '#4caf50';
        textColor = 'white';
        displayText = '✓';
      } else if (value === '△') {
        backgroundColor = '#ffeb3b';
        textColor = '#333';
        displayText = '△';
      } else if (value === '×') {
        backgroundColor = '#f44336';
        textColor = 'white';
        displayText = '✕';
      } else {
        backgroundColor = '#f0f0f0';
        displayText = '';
      }
    } else {
      // 数値型の場合
      if (value !== undefined) {
        const normalizedValue = Math.min(100, Math.max(0, value));
        const hue = (normalizedValue / 100) * 120;
        backgroundColor = `hsl(${hue}, 70%, 50%)`;
        textColor = normalizedValue > 50 ? 'white' : '#333';
        displayText = value.toString().substring(0, 2);
      } else {
        backgroundColor = '#f0f0f0';
      }
    }
    
    dayCell.textContent = displayText;
    dayCell.style.backgroundColor = backgroundColor;
    dayCell.style.color = textColor;
    
    // 今日をハイライト
    if (dateString === todayString) {
      dayCell.style.border = '1px solid #e67e22';
      dayCell.style.boxShadow = '0 0 0 1px #e67e22 inset';
    }
    
    // ホバーエフェクト
    dayCell.addEventListener('mouseenter', () => {
      dayCell.style.transform = 'scale(1.1)';
      dayCell.style.zIndex = '10';
    });
    
    dayCell.addEventListener('mouseleave', () => {
      dayCell.style.transform = 'scale(1)';
    });
    
    calendarDiv.appendChild(dayCell);
  }
  
  sectionDiv.appendChild(calendarDiv);
  
  return sectionDiv;
}

// 統計情報を計算
function calculateHabitStats(habitData, year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const daysInMonth = lastDay.getDate();
  
  let successCount = 0;
  let partialCount = 0;
  let failureCount = 0;
  
  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month, day);
    const dateString = dateObj.toISOString().split('T')[0];
    const value = habitData[dateString];
    
    if (value === '〇') {
      successCount++;
    } else if (value === '△') {
      partialCount++;
    } else if (value === '×') {
      failureCount++;
    }
  }
  
  const successRate = daysInMonth > 0 
    ? Math.round((successCount / daysInMonth) * 100)
    : 0;
  
  return {
    successCount,
    partialCount,
    failureCount,
    successRate
  };
}
