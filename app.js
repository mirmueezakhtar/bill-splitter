import { computeBill, money, shareText, encodeBill, decodeBill } from './split.js';

const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'bill-splitter:v1';

function blank() {
  return {
    title: 'Dinner',
    people: [{ id: uid(), name: 'Me' }],
    items: [{ id: uid(), name: '', price: '', qty: 1, people: [] }],
    tax: 0, service: 0, taxOnService: false,
    discount: { type: 'percent', value: 0 },
    tip: { type: 'amount', value: 0, split: 'equal' },
    roundTo: 0, payer: null,
  };
}

function load() {
  if (location.hash.startsWith('#b=')) {
    try { return { ...blank(), ...decodeBill(location.hash.slice(3)) }; } catch { /* bad link, fall through */ }
  }
  try { const s = localStorage.getItem(KEY); if (s) return { ...blank(), ...JSON.parse(s) }; } catch { /* ignore */ }
  return blank();
}

let bill = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(bill)); } catch { /* ignore */ } };

function renderPeople() {
  $('#people').innerHTML = bill.people.map((p) => `<span class="person">${esc(p.name)}<button type="button" data-del="${p.id}" aria-label="Remove ${esc(p.name)}">&times;</button></span>`).join('');
  const sel = $('#payer');
  sel.innerHTML = '<option value="">nobody yet</option>' + bill.people.map((p) => `<option value="${p.id}"${p.id === bill.payer ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
}

function renderItems() {
  $('#items').innerHTML = bill.items.map((it) => `
    <div class="item" data-id="${it.id}">
      <div class="item-row">
        <input class="i-name" value="${esc(it.name)}" placeholder="Item" aria-label="Item name">
        <input class="i-qty" type="number" inputmode="numeric" min="1" value="${esc(it.qty)}" aria-label="Quantity">
        <input class="i-price" type="number" inputmode="decimal" min="0" value="${esc(it.price)}" placeholder="Price" aria-label="Price each">
        <button type="button" class="del" aria-label="Remove item">&times;</button>
      </div>
      <div class="who">${bill.people.map((p) => `<button type="button" class="tag${it.people.includes(p.id) ? ' on' : ''}" data-p="${p.id}">${esc(p.name)}</button>`).join('')}
        <span class="muted small-text">${it.people.length ? `${it.people.length} sharing` : 'everyone'}</span></div>
    </div>`).join('');
}

function renderExtras() {
  $('#title').value = bill.title;
  $('#tax').value = bill.tax || '';
  $('#service').value = bill.service || '';
  $('#discount').value = bill.discount.value || '';
  $('#discount-type').value = bill.discount.type;
  $('#tip').value = bill.tip.value || '';
  $('#tip-type').value = bill.tip.type;
  $('#tip-split').value = bill.tip.split;
  $('#round').value = String(bill.roundTo || 0);
  $('#tax-on-service').checked = !!bill.taxOnService;
}

function renderResult() {
  const r = computeBill(bill);
  $('#grand').textContent = money(r.total);
  const parts = [`items ${money(r.subtotal)}`];
  if (r.discount) parts.push(`discount -${money(r.discount)}`);
  if (r.service) parts.push(`service ${money(r.service)}`);
  if (r.tax) parts.push(`tax ${money(r.tax)}`);
  if (r.tip) parts.push(`tip ${money(r.tip)}`);
  $('#breakdown').textContent = parts.join(' · ');
  $('#shares').innerHTML = r.rows.map((p) => `
    <div class="share"><span>${esc(p.name)}${r.payer === p.name ? ' <small>paid</small>' : ''}</span>
    <strong>${money(p.pays)}</strong></div>`).join('');
  $('#warnings').textContent = r.warnings.join(' ')
    + (r.roundingDiff ? ` Rounding ${r.roundingDiff > 0 ? 'collects' : 'misses'} ${money(Math.abs(r.roundingDiff))}; pick who paid to settle it.` : '');
  const text = shareText(bill, r);
  $('#preview').textContent = text;
  $('#whatsapp').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function all() { renderPeople(); renderItems(); renderExtras(); renderResult(); }
function changed() { save(); renderResult(); }

$('#add-person').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#person-name').value.trim();
  if (!name) return;
  bill.people.push({ id: uid(), name });
  $('#person-name').value = '';
  save(); renderPeople(); renderItems(); renderResult();
  $('#person-name').focus();
});
$('#people').addEventListener('click', (e) => {
  const id = e.target.dataset.del;
  if (!id) return;
  bill.people = bill.people.filter((p) => p.id !== id);
  bill.items.forEach((it) => { it.people = it.people.filter((x) => x !== id); });
  if (bill.payer === id) bill.payer = null;
  save(); all();
});
$('#add-item').addEventListener('click', () => {
  bill.items.push({ id: uid(), name: '', price: '', qty: 1, people: [] });
  save(); renderItems(); renderResult();
  document.querySelector('#items .item:last-child .i-name').focus();
});
$('#items').addEventListener('input', (e) => {
  const it = bill.items.find((x) => x.id === e.target.closest('.item')?.dataset.id);
  if (!it) return;
  if (e.target.classList.contains('i-name')) it.name = e.target.value;
  if (e.target.classList.contains('i-qty')) it.qty = e.target.value === '' ? 1 : Number(e.target.value);
  if (e.target.classList.contains('i-price')) it.price = e.target.value;
  changed();
});
$('#items').addEventListener('click', (e) => {
  const box = e.target.closest('.item');
  const it = bill.items.find((x) => x.id === box?.dataset.id);
  if (!it) return;
  if (e.target.classList.contains('del')) { bill.items = bill.items.filter((x) => x !== it); }
  else if (e.target.dataset.p) {
    const id = e.target.dataset.p;
    it.people = it.people.includes(id) ? it.people.filter((x) => x !== id) : [...it.people, id];
  } else return;
  save(); renderItems(); renderResult();
});

const num = (v) => (v === '' ? 0 : Number(v));
$('#title').addEventListener('input', (e) => { bill.title = e.target.value; changed(); });
$('#tax').addEventListener('input', (e) => { bill.tax = num(e.target.value); changed(); });
$('#service').addEventListener('input', (e) => { bill.service = num(e.target.value); changed(); });
$('#discount').addEventListener('input', (e) => { bill.discount.value = num(e.target.value); changed(); });
$('#discount-type').addEventListener('change', (e) => { bill.discount.type = e.target.value; changed(); });
$('#tip').addEventListener('input', (e) => { bill.tip.value = num(e.target.value); changed(); });
$('#tip-type').addEventListener('change', (e) => { bill.tip.type = e.target.value; changed(); });
$('#tip-split').addEventListener('change', (e) => { bill.tip.split = e.target.value; changed(); });
$('#round').addEventListener('change', (e) => { bill.roundTo = Number(e.target.value); changed(); });
$('#tax-on-service').addEventListener('change', (e) => { bill.taxOnService = e.target.checked; changed(); });
$('#payer').addEventListener('change', (e) => { bill.payer = e.target.value || null; changed(); });

async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  const old = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = old; }, 1200);
}
$('#copy').addEventListener('click', (e) => copy($('#preview').textContent, e.target));
$('#link').addEventListener('click', (e) => copy(`${location.origin}${location.pathname}#b=${encodeBill(bill)}`, e.target));
$('#reset').addEventListener('click', () => {
  if (!confirm('Start a new bill? The current one will be cleared.')) return;
  bill = blank(); history.replaceState(null, '', location.pathname); save(); all();
});

all();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
