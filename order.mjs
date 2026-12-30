// Снимки одной заявки. Согласование количества и факт платежа независимы.
export const stages = [
  { id: 'received', name: 'Заявка принята' },
  { id: 'matching', name: 'Подбор товаров' },
  { id: 'offered', name: 'Проверка' },
  { id: 'confirmed', name: 'Согласовано' },
];

const supplierFields = ['supplierName', 'supplierSku', 'unitPriceKopecks', 'lineTotalKopecks', 'shippingEta'];

export function checkOrder(order) {
  function verify(value) {
    if (!value) throw new Error('Проверьте данные заявки и привязку счёта');
  }
  verify(order.currency === 'RUB' && order.invoice.number === 'DEMO-' + order.number);
  verify(order.invoice.filename === 'invoice-demo.pdf' && order.invoice.isTraining);
  verify(order.totalCount === order.items.length);
  verify(new Set(order.items.map(item => item.id)).size === order.totalCount);
  let total = 0, matched = 0;
  for (const item of order.items) {
    verify(item.clientName && item.quantity > 0 && Number.isInteger(item.quantity) && item.unit);
    if (item.status === 'pending') {
      verify(supplierFields.every(field => item[field] === null));
      continue;
    }
    verify(item.status === 'matched' && item.supplierName && item.supplierSku);
    verify(Number.isSafeInteger(item.unitPriceKopecks) && item.unitPriceKopecks > 0);
    verify(item.unitPriceKopecks * item.quantity === item.lineTotalKopecks);
    total += item.lineTotalKopecks;
    matched++;
  }
  verify(Number.isSafeInteger(total) && total === order.totalKopecks && matched === order.processedCount);
}

export function createView(order, stage) {
  const step = stages.findIndex(s => s.id === stage);
  if (step < 0) throw new Error('Неизвестный этап');
  const hasInvoice = stage === 'offered' || stage === 'confirmed';
  // На ранних этапах показываем меньше данных, без вымышленных цен.
  const visible = hasInvoice ? order.items.length : stage === 'matching' ? 4 : 0;
  const items = order.items.map((row, i) => {
    if (i < visible) return row;
    const pending = { ...row, status: 'pending' };
    for (const key of supplierFields) pending[key] = null;
    return pending;
  });
  const priced = items.filter(row => row.status === 'matched');
  return {
    items, step, stage, matched: priced.length,
    total: priced.length ? priced.reduce((sum, r) => sum + r.lineTotalKopecks, 0) : null,
    invoice: hasInvoice ? order.invoice : null,
    payment: hasInvoice ? order.paymentStatus : null,
  };
}

export function filterItems(items, status, query) {
  const normalize = s => s.trim().toLowerCase().replaceAll('ё', 'е').replace(/\s+/g,' ');
  const q = normalize(query);
  return items.filter(row => (status === 'all' || row.status === status) &&
    [row.clientName, row.supplierName, row.supplierSku].some(text => text && normalize(text).includes(q)));
}
