// tracker-heatmap.js: ヒートマップ描画分割
export function scrollToToday(isToday) {
  try {
    const scrollableContainer = document.querySelector('.scrollable-columns');
    const todayColumns = document.querySelectorAll('.today-column');
    
    if (todayColumns.length > 0 && scrollableContainer) {
      // ヘッダーの今日の列を基準にする
      const todayColumn = Array.from(todayColumns).find(col => col.tagName === 'TH');
      if (todayColumn) {
        const containerWidth = scrollableContainer.offsetWidth;
        const columnLeft = todayColumn.offsetLeft;
        const columnWidth = todayColumn.offsetWidth;
        
        // 今日の列が中央に来るようにスクロール
        const scrollLeft = columnLeft - (containerWidth / 2) + (columnWidth / 2);
        scrollableContainer.scrollLeft = Math.max(0, scrollLeft);
        console.log('今日の列までスクロールしました:', scrollLeft);
      }
    }
  } catch (error) {
    console.error('スクロール処理でエラー:', error);
  }
}

export function synchronizeRowHeights() {
  try {
    const fixedRows = document.querySelectorAll('#fixedTable tr');
    const scrollableRows = document.querySelectorAll('#scrollableTable tr');

    for (let i = 0; i < Math.min(fixedRows.length, scrollableRows.length); i++) {
      const fixedHeight = fixedRows[i].offsetHeight;
      const scrollableHeight = scrollableRows[i].offsetHeight;
      const maxHeight = Math.max(fixedHeight, scrollableHeight);
      
      if (maxHeight > 0) {
        fixedRows[i].style.height = maxHeight + 'px';
        scrollableRows[i].style.height = maxHeight + 'px';
      }
    }
    console.log(`行の高さを同期しました: ${fixedRows.length}行`);
  } catch (error) {
    console.error('行高さ同期でエラー:', error);
  }
}
