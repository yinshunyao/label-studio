const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

const DELIVERY_MODE = true;

function sanitizeDeliveryText(s) {
  if (!DELIVERY_MODE) return String(s ?? '');
  const str = String(s ?? '');
  return str
    .replace(/\([^)]*\)/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([，。！？、])/g, '$1')
    .trim();
}

function sanitizeDeliveryDOM(root) {
  if (!DELIVERY_MODE) return;
  const r = root || document;
  const walker = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node || !node.parentElement) return NodeFilter.FILTER_REJECT;
      const tag = node.parentElement.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(n => {
    const next = sanitizeDeliveryText(n.nodeValue);
    if (next !== n.nodeValue) n.nodeValue = next;
  });
}

function formatNum(n) {
  const s = String(n);
  if (s.length <= 4) return s;
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatTime(ts) {
  try {
    return new Date(Number(ts) || Date.now()).toLocaleString();
  } catch {
    return '';
  }
}

function escapeHTML(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseUsers(input) {
  const s = Array.isArray(input) ? input.join(',') : String(input || '');
  const arr = s.split(/[,，\n]/g).map(x => x.trim()).filter(Boolean);
  return Array.from(new Set(arr));
}

function joinUsers(arr) {
  const a = parseUsers(arr);
  return a.length ? a.join('、') : '—';
}

function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h) + str.charCodeAt(i);
  return h | 0;
}

function toast(type, title, desc) {
  const t = document.createElement('div');
  t.className = `toast ${type === 'success' ? 'success' : 'error'}`;
  const icon = type === 'success'
    ? '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>';

  t.innerHTML = `
        <div class="ic" aria-hidden="true">${icon}</div>
        <div class="c">
          <div class="t">${sanitizeDeliveryText(title)}</div>
          <div class="d">${sanitizeDeliveryText(desc)}</div>
        </div>
        <div class="x" aria-label="关闭">✕</div>
      `;

  $('#toasts').appendChild(t);
  $('.x', t).addEventListener('click', () => t.remove());
  setTimeout(() => { if (t.isConnected) t.remove(); }, 3000);
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

