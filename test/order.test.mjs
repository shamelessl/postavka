import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createView, filterItems, checkOrder } from '../site/order.mjs';

const order = JSON.parse(await readFile(new URL('../site/order.json', import.meta.url), 'utf8'));

test('Счёт и девять подтверждённых цен бьются до копейки', () => {
  checkOrder(order);
  const view = createView(order, 'offered');
  assert.equal(view.total, 13178600);
  assert.equal(view.matched, 9);
  assert.equal(view.invoice.number, 'DEMO-853933');
  assert.equal(view.payment, 'unpaid');
  assert.equal(view.items[9].quantity, 4);
  for (const key of ['supplierName', 'supplierSku', 'unitPriceKopecks', 'lineTotalKopecks', 'shippingEta']) {
    assert.equal(view.items[9][key], null);
  }
});

test('До предложения скрыты документ и ещё неизвестные данные', () => {
  const snapshot = structuredClone(order);
  const start = createView(order, 'received');
  assert.equal(start.total, null);
  assert.equal(start.invoice, null);
  assert.equal(start.payment, null);
  const partial = createView(order, 'matching');
  assert.equal(partial.matched, 4);
  assert.equal(partial.total, 5473400);
  assert.equal(partial.invoice, null);
  for (const item of partial.items.slice(4)) {
    assert.equal(item.supplierName, null);
    assert.equal(item.lineTotalKopecks, null);
    assert.equal(item.shippingEta, null);
  }
  assert.deepEqual(order, snapshot);
});

test('Согласование не делает счёт оплаченным и не создаёт десятую цену', () => {
  const confirmed = createView(order, 'confirmed');
  assert.equal(confirmed.total, 13178600);
  assert.equal(confirmed.payment, 'unpaid');
  assert.equal(confirmed.matched, 9);
  assert.equal(confirmed.items[9].status, 'pending');
});

test('Название, артикул и пустой результат, фильтры не меняют счёт', () => {
  const view = createView(order, 'offered');
  const ids = (status, q) => filterItems(view.items, status, q).map(x => x.id);
  assert.deepEqual(ids('pending', '  трОЙник  '), [10]);
  assert.deepEqual(ids('matched', 'тройник'), [5]);
  assert.deepEqual(ids('all', 'sinIKON'), [1]);
  assert.deepEqual(ids('all', 'дУ110'), [1,2]);
  assert.deepEqual(ids('all', 'demo-009'), [9]);
  assert.deepEqual(ids('all', 'нет такого'), []);
  assert.equal(view.total, 13178600);
  assert.equal(view.items.length, 10);
});

test('Несогласованный документ не показываем как действительный', () => {
  for (const mutate of [
    o => o.items[3].quantity++,
    o => o.totalKopecks++,
    o => o.items[1].id = o.items[0].id,
    o => o.processedCount--,
    o => o.items[9].unitPriceKopecks = 0,
    o => o.invoice.number = 'DEMO-1',
    o => o.items[2].status = 'other',
  ]) {
    const bad = structuredClone(order);
    mutate(bad);
    assert.throws(() => checkOrder(bad));
  }
});
