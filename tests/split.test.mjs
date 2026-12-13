import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate, computeBill, shareText, encodeBill, decodeBill, money } from '../split.js';

const people = [{ id: 'a', name: 'Ali' }, { id: 's', name: 'Sara' }, { id: 'h', name: 'Hamza' }];
const base = (extra = {}) => ({
  title: 'Dinner', people,
  items: [
    { name: 'Karahi', price: 2400, qty: 1, people: [] },
    { name: 'Naan', price: 60, qty: 6, people: [] },
    { name: 'Margarita', price: 450, qty: 1, people: ['s'] },
    { name: 'Steak', price: 1850, qty: 1, people: ['h'] },
    { name: 'Raita', price: 150, qty: 1, people: ['a', 's'] },
  ],
  discount: { type: 'percent', value: 0 }, service: 0, tax: 0, taxOnService: false,
  tip: { type: 'amount', value: 0, split: 'equal' }, roundTo: 0, payer: null, ...extra,
});

test('allocate always sums to the amount and splits fairly', () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocate(0, [1, 2]), [0, 0]);
  assert.deepEqual(allocate(10, [0, 0]), [0, 0]);
  for (let amt = 1; amt < 200; amt += 7) {
    const parts = allocate(amt, [3, 1, 7, 2]);
    assert.equal(parts.reduce((a, b) => a + b, 0), amt);
  }
});

test('items are split only between the people who shared them', () => {
  const r = computeBill(base());
  const by = Object.fromEntries(r.rows.map((x) => [x.name, x.items / 100]));
  assert.deepEqual(by, { Ali: 995, Sara: 1445, Hamza: 2770 });
  assert.equal(r.total, 521000);
});

test('tax, service and tip match a hand calculation', () => {
  const r = computeBill(base({ tax: 16, service: 5, tip: { type: 'amount', value: 300, split: 'equal' } }));
  assert.equal(r.total, 660410); // 5210 + 260.50 + 833.60 + 300
  assert.equal(r.rows[0].exact, 130395);
  assert.equal(r.rows.reduce((a, x) => a + x.exact, 0), r.total);
});

test('tax on service charge changes the tax base', () => {
  const off = computeBill(base({ tax: 10, service: 10 }));
  const on = computeBill(base({ tax: 10, service: 10, taxOnService: true }));
  assert.equal(on.tax - off.tax, Math.round(off.service * 0.1));
});

test('percent and amount discounts are shared by what people ate', () => {
  const r = computeBill(base({ discount: { type: 'percent', value: 10 } }));
  assert.equal(r.discount, 52100);
  assert.ok(r.rows[2].discount > r.rows[0].discount);
  const big = computeBill(base({ discount: { type: 'amount', value: 999999 } }));
  assert.equal(big.total, 0);
  assert.match(big.warnings[0], /capped/);
});

test('proportional tip follows the food share', () => {
  const r = computeBill(base({ tip: { type: 'percent', value: 10, split: 'proportional' } }));
  assert.equal(r.tip, 52100);
  assert.ok(r.rows[2].tip > r.rows[1].tip && r.rows[1].tip > r.rows[0].tip);
});

test('rounding without a payer reports the difference', () => {
  const r = computeBill(base({ tax: 16, roundTo: 10 }));
  assert.ok(r.rows.every((x) => x.pays % 1000 === 0));
  assert.equal(r.collected - r.total, r.roundingDiff);
});

test('the payer absorbs rounding so the bill is covered exactly', () => {
  const r = computeBill(base({ tax: 16, service: 5, roundTo: 10, payer: 'a' }));
  assert.equal(r.collected, r.total);
  assert.equal(r.roundingDiff, 0);
  assert.equal(r.rows[0].owes, 0);
  assert.equal(r.rows[1].owes, r.rows[1].pays);
});

test('quantity, empty rows and unknown people are handled', () => {
  const r = computeBill({ ...base(), items: [{ name: 'Tea', price: 100, qty: 3, people: ['ghost'] }, { name: '', price: '', qty: 1, people: [] }] });
  assert.equal(r.total, 30000);
  assert.equal(r.rows[0].items, 10000);
});

test('no people gives a warning instead of crashing', () => {
  const r = computeBill({ ...base(), people: [] });
  assert.equal(r.total, 0);
  assert.ok(r.warnings.length > 0);
});

test('share text has totals and who to pay', () => {
  const bill = base({ tax: 16, payer: 'a', roundTo: 10 });
  const text = shareText(bill, computeBill(bill));
  assert.match(text, /^\*Dinner\*/);
  assert.match(text, /Send to Ali:/);
  assert.match(text, /- Hamza Rs 3,210/);
});

test('share link round-trips, including Urdu text', () => {
  const bill = base({ title: 'ناشتہ' });
  assert.deepEqual(decodeBill(encodeBill(bill)), bill);
  assert.doesNotMatch(encodeBill(bill), /[+/=]/);
});

test('money formatting', () => {
  assert.equal(money(123456), 'Rs 1,234.56');
  assert.equal(money(500000), 'Rs 5,000');
});
