// tracker-table.js: 習慣トラッカー描画分割
export function renderTable({ mChartItems, trackingData, columnVisibility, saveTrackingResult }) {
  // ...元のrenderTable関数の内容を移植...
}
export function getSmallItems(mChartItems) {
  // トラッキング対象の習慣項目（3階層のもの）を返す
  // ID形式："X-Y-Z" の形式（例："1-8-1"）
  // または trackerFlag === true で有効なIDを持つすべての項目
  if (!Array.isArray(mChartItems)) return [];
  
  const filtered = mChartItems.filter(i => {
    if (!i || !i.id || i.id === 'undefined' || typeof i.id !== 'string' || i.id.trim() === '') {
      return false;
    }
    if (i.trackerFlag !== true) {
      return false;
    }
    if (i.type === '実施項目') {
      return false;
    }
    return true;
  });
  
  // Log if we're filtering out items with invalid IDs
  const invalidItems = mChartItems.filter(i => 
    i && 
    i.trackerFlag === true && 
    i.type !== '実施項目' &&
    (!i.id || i.id === 'undefined' || typeof i.id !== 'string' || i.id.trim() === '')
  );
  if (invalidItems.length > 0) {
    console.warn('Filtering out items with invalid IDs:', invalidItems);
  }
  
  console.log('getSmallItems: 返す項目', filtered.map(i => ({ id: i.id, title: i.title })));
  
  return filtered;
}
export function getExecutionItems(mChartItems, parentId) {
  return mChartItems.filter(i =>
    i.parentId === parentId &&
    i.trackerFlag === true &&
    (i.type === "実施項目" || i.type === "小項目")
  );
}
