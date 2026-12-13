// Bill maths. Works in paisa (integer hundredths) so totals always add up.

// Split an integer amount by weights, giving leftover units to the largest
// fractional parts (largest remainder method). Sum of result === amount.
export function allocate(amount, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (amount === 0 || total === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const base = exact.map((x) => Math.floor(x));
  let left = amount - base.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) base[order[k][1]] += 1;
  return base;
}

export const toPaisa = (x) => Math.round(Number(x || 0) * 100);
export const fromPaisa = (p) => p / 100;

// bill = {
//   people: [{id, name}],
//   items: [{name, price, qty, people: [ids]}]   // empty people = shared by everyone
//   discount: {type: 'percent'|'amount', value},
//   service: percent, tax: percent, taxOnService: bool,
//   tip: {type: 'percent'|'amount', value, split: 'proportional'|'equal'},
//   roundTo: 0|1|5|10|50|100 (rupees), payer: id|null
// }
export function computeBill(bill) {
  const people = bill.people || [];
  const n = people.length;
  const idx = new Map(people.map((p, i) => [p.id, i]));
  const sub = new Array(n).fill(0);
  const itemRows = [];
  const warnings = [];

  for (const item of bill.items || []) {
    const price = toPaisa(item.price) * Math.max(0, Number(item.qty ?? 1) || 0);
    if (!price) continue;
    let who = (item.people || []).filter((id) => idx.has(id)).map((id) => idx.get(id));
    if (!who.length) who = people.map((_, i) => i);
    if (!who.length) { warnings.push(`"${item.name || 'item'}" has nobody to pay for it`); continue; }
    const weights = new Array(n).fill(0);
    who.forEach((i) => { weights[i] = 1; });
    const shares = allocate(price, weights);
    shares.forEach((s, i) => { sub[i] += s; });
    itemRows.push({ name: item.name || 'Item', total: price, shared: who.length });
  }

  const subtotal = sub.reduce((a, b) => a + b, 0);
  const d = bill.discount || {};
  let discount = d.type === 'amount' ? toPaisa(d.value) : Math.round((subtotal * (Number(d.value) || 0)) / 100);
  if (discount > subtotal) { warnings.push('Discount is bigger than the bill, capped at the subtotal'); discount = subtotal; }
  const disc = allocate(discount, sub);
  const afterDisc = sub.map((s, i) => s - disc[i]);
  const net = subtotal - discount;

  const service = Math.round((net * (Number(bill.service) || 0)) / 100);
  const serv = allocate(service, afterDisc);
  const taxBase = net + (bill.taxOnService ? service : 0);
  const tax = Math.round((taxBase * (Number(bill.tax) || 0)) / 100);
  const taxWeights = afterDisc.map((v, i) => v + (bill.taxOnService ? serv[i] : 0));
  const taxS = allocate(tax, taxWeights);

  const t = bill.tip || {};
  const tip = t.type === 'amount' ? toPaisa(t.value) : Math.round((net * (Number(t.value) || 0)) / 100);
  const tipS = allocate(tip, t.split === 'equal' ? people.map(() => 1) : afterDisc);

  const exact = people.map((_, i) => afterDisc[i] + serv[i] + taxS[i] + tipS[i]);
  const grand = exact.reduce((a, b) => a + b, 0);

  // Round each person to a convenient note; the payer (or first person) absorbs the difference.
  const step = toPaisa(bill.roundTo || 0);
  let pay = exact.slice();
  let roundingDiff = 0;
  if (step > 0 && n > 0) {
    pay = exact.map((x) => Math.round(x / step) * step);
    roundingDiff = pay.reduce((a, b) => a + b, 0) - grand;
  }

  const payerIdx = bill.payer != null && idx.has(bill.payer) ? idx.get(bill.payer) : null;
  if (payerIdx !== null && step > 0) {
    // the person who paid the bill takes whatever the rounding leaves over
    pay[payerIdx] = grand - pay.reduce((a, b, i) => (i === payerIdx ? a : a + b), 0);
    roundingDiff = 0;
  }
  const rows = people.map((p, i) => ({
    id: p.id,
    name: p.name || `Person ${i + 1}`,
    items: sub[i],
    discount: disc[i],
    service: serv[i],
    tax: taxS[i],
    tip: tipS[i],
    exact: exact[i],
    pays: pay[i],
    owes: payerIdx === null || payerIdx === i ? 0 : pay[i],
  }));

  return {
    rows,
    items: itemRows,
    subtotal, discount, service, tax, tip,
    total: grand,
    collected: pay.reduce((a, b) => a + b, 0),
    roundingDiff,
    payer: payerIdx === null ? null : rows[payerIdx].name,
    warnings,
  };
}

export function money(p, symbol = 'Rs') {
  const v = fromPaisa(p);
  const s = Number.isInteger(v) ? v.toLocaleString('en-PK') : v.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${symbol} ${s}`;
}

// Plain text that reads well in WhatsApp (bold with *asterisks*).
export function shareText(bill, result, symbol = 'Rs') {
  const lines = [`*${bill.title || 'Bill'}*`];
  lines.push(`Total ${money(result.total, symbol)}`
    + (result.tax ? `, incl. ${bill.tax}% tax` : '')
    + (result.service ? `, ${bill.service}% service` : '')
    + (result.tip ? `, tip ${money(result.tip, symbol)}` : '')
    + (result.discount ? `, after ${money(result.discount, symbol)} discount` : ''));
  lines.push('');
  for (const r of result.rows) {
    const who = result.payer && r.name === result.payer ? ' (paid the bill)' : '';
    lines.push(`${r.name}: *${money(r.pays, symbol)}*${who}`);
  }
  if (result.payer) {
    const debtors = result.rows.filter((r) => r.owes > 0);
    if (debtors.length) {
      lines.push('');
      lines.push(`Send to ${result.payer}:`);
      for (const r of debtors) lines.push(`- ${r.name} ${money(r.owes, symbol)}`);
    }
  }
  if (result.roundingDiff) {
    lines.push('');
    lines.push(`(rounded, ${result.roundingDiff > 0 ? 'extra' : 'short'} ${money(Math.abs(result.roundingDiff), symbol)})`);
  }
  return lines.join('\n');
}

// Compact URL-safe encoding of the bill for sharing a link.
export function encodeBill(bill) {
  const json = JSON.stringify(bill);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBill(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
