// Interface toolkit: escaping, DOM patching, dialogs, toasts, icons, dials, sound and haptics.
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const P = {
  menu: 'M4 7h16M4 12h16M4 17h10', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  home: 'M12 3c3 2.5 4 6 4 10H8c0-4 1-7.5 4-10zM8 11l-3 4 3 .5M16 11l3 4-3 .5M10.5 17v3M13.5 17v3', planet: 'M17.5 12a5.5 5.5 0 11-11 0 5.5 5.5 0 0111 0zM7 14.5c-3 2-4.600 3.700-4 4.500.8 1.200 5.600-.8 10.800-4.300s8.600-7.200 7.800-8.300c-.5-.8-2.700-.3-5.500 1', goals: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16.500a4.500 4.500 0 100-9 4.500 4.500 0 000 9zM12 12h.01', library: 'M5 5h14M5 12h14M5 19h9', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  spiritual: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5M6 6l2 2M18 6l-2 2M6 18l2-2M18 18l-2-2', mental: 'M9 18h6M10 21h4M8.500 15C6.500 13.500 6 11.500 6 10a6 6 0 0112 0c0 1.500-.5 3.500-2.500 5zM12 15v-4', physical: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10', academic: 'M12 6c-2.500-1.500-5-2-8-2v14c3 0 5.500.5 8 2 2.500-1.500 5-2 8-2V4c-3 0-5.500.5-8 2zM12 6v14', financial: 'M4 19h16M6 15l4-5 3.500 3L19 6M15 6h4v4',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', copy: 'M9 9h10v11H9zM5 15V4h10', pause: 'M9 6v12M15 6v12', play: 'M8 5l11 7-11 7z', box: 'M4 8h16v12H4zM3 4h18v4H3zM10 12h4', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', flag: 'M6 21V4h11l-2 4 2 4H6', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', save: 'M12 4v11M7 11l5 5 5-5M5 20h14', open: 'M12 16V5M7 9l5-5 5 5M5 20h14', move: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4', go: 'M5 12h14M13 6l6 6-6 6',
};
export const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.dots}"/></svg>`;

/** Patches live DOM to match new HTML, so transitions, focus and scroll positions survive updates. */
export function patch(el, html) { const t = el.cloneNode(false); t.innerHTML = html; kids(el, t); }
function kids(a, b) {
  const want = [...b.childNodes], have = [...a.childNodes];
  want.forEach((w, i) => { const h = have[i]; if (!h) a.append(w); else if (h.nodeType !== w.nodeType || h.nodeName !== w.nodeName || h.dataset?.k !== w.dataset?.k) h.replaceWith(w); else if (h.nodeType === 3) { if (h.data !== w.data) h.data = w.data; } else { attrs(h, w); kids(h, w); } });
  have.slice(want.length).forEach((h) => h.remove());
}
function attrs(h, w) {
  for (const { name } of [...h.attributes]) if (!w.hasAttribute(name) && !(name === 'open' && h.nodeName === 'DETAILS')) h.removeAttribute(name);
  for (const { name, value } of w.attributes) if (h.getAttribute(name) !== value) h.setAttribute(name, value);
  if (h !== document.activeElement) { if (h.nodeName === 'INPUT') { if (h.type === 'checkbox') h.checked = w.hasAttribute('checked'); else h.value = w.getAttribute('value') || ''; } }
}

/** Progress ring. */
export function dial(pct, { size = 66, w = 6, color = 'var(--blue)', inner = '', label = '' } = {}) {
  const r = 50 - w * 50 / size, c = 2 * Math.PI * r, k = Math.max(0, Math.min(100, pct));
  return `<div class="dial" style="width:${size}px;height:${size}px" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${r}" stroke="rgba(150,170,230,.22)" stroke-width="${w * 100 / size}"/><circle cx="50" cy="50" r="${r}" stroke="${color}" stroke-width="${w * 100 / size}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - k / 100)}" ${k ? '' : 'opacity="0"'} style="filter:drop-shadow(0 0 5px ${color})"/></svg><div class="in">${inner}</div></div>`;
}

const LV = ['#8b93a7', '#ffffff', '#00BFFF', '#FF2DAA', '#FF8A1F', '#9b5cff', '#4ff3ff', '#FFCF4A', 'url(#gpb)', 'url(#gco)'], GL = ['#8b93a7', '#fff', '#00BFFF', '#FF2DAA', '#FF8A1F', '#7028E4', '#4ff3ff', '#FFCF4A', '#FF2DAA', '#7028E4'];
/** Hot Hand emblem: rings, arcs and orbiting sparks multiply as the level climbs. */
export function emblem(level, n) {
  const c = LV[level], g = GL[level], arcs = [1, 2, 3].map((k) => level >= k * 2 ? `<circle class="spin ${k % 2 ? '' : 'back'}" cx="50" cy="50" r="${43 + k * 5}" fill="none" stroke="${c}" stroke-width="${2.6 - k * .5}" stroke-dasharray="${30 + k * 16} ${70 - k * 8}" stroke-linecap="round" opacity="${.95 - k * .18}"/>` : '').join('');
  const sparks = level ? `<g class="spin back">${Array.from({ length: Math.min(level + 1, 9) }, (_, k) => { const a = k / Math.min(level + 1, 9) * 6.283; return `<circle cx="${(50 + 44 * Math.cos(a)).toFixed(1)}" cy="${(50 + 44 * Math.sin(a)).toFixed(1)}" r="${k % 2 ? 1.7 : 2.6}" fill="#fff"/>`; }).join('')}</g>` : '';
  return `<div class="emb ${level > 7 ? 'anim' : ''}"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="gpb"><stop stop-color="#FF2DAA"/><stop offset="1" stop-color="#00BFFF"/></linearGradient><linearGradient id="gco"><stop stop-color="#FF2DAA"/><stop offset=".35" stop-color="#7028E4"/><stop offset=".7" stop-color="#00BFFF"/><stop offset="1" stop-color="#FFCF4A"/></linearGradient><radialGradient id="ga"><stop offset=".2" stop-color="${g}" stop-opacity=".6"/><stop offset="1" stop-color="${g}" stop-opacity="0"/></radialGradient></defs>${level ? '<circle class="aura" cx="50" cy="50" r="58" fill="url(#ga)"/>' : ''}<g class="hue"><circle cx="50" cy="50" r="37" fill="rgba(8,10,20,.72)" stroke="${c}" stroke-width="4"/>${arcs}</g>${sparks}</svg><span class="n">${n}</span></div>`;
}

/* ---------- dialogs ---------- */
export function dialog(title, html, onReady) {
  const d = document.createElement('dialog'), from = document.activeElement; d.setAttribute('aria-label', title);
  d.innerHTML = `<header><h2>${esc(title)}</h2><button class="ico" data-close aria-label="Close">${icon('close')}</button></header><div>${html}</div>`;
  document.body.append(d); d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { d.remove(); if (from?.isConnected) from.focus({ preventScroll: true }); dispatchEvent(new Event('ui:dialog')); });
  d.showModal(); dispatchEvent(new Event('ui:dialog')); onReady?.(d); return d;
}
/** Choice list. Resolves with the picked value, or null when dismissed. */
export const choose = (title, options, note = '') => new Promise((ok) => {
  let v = null; const d = dialog(title, `${note ? `<p>${esc(note)}</p>` : ''}<div class="opts">${options.map((o, i) => `<button class="opt ${o.warn ? 'warn' : ''}" data-i="${i}">${o.icon ? icon(o.icon) : ''}<span><b>${esc(o.label)}</b>${o.note ? `<small>${esc(o.note)}</small>` : ''}</span></button>`).join('')}</div>`);
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { v = options[b.dataset.i].value; d.close(); } }); d.addEventListener('close', () => ok(v));
});
export function toast(text, action, run) {
  const t = document.createElement('div'); t.className = 'toast'; const s = document.createElement('span'); s.textContent = text; t.append(s);
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { run(); t.remove(); }; t.append(b); }
  const box = $('#toasts'); while (box.children.length > 2) box.firstChild.remove(); box.append(t); setTimeout(() => t.remove(), action ? 7000 : 4200);
}

/* ---------- feedback ---------- */
export const feel = { haptics: true, sound: false };
let hapticLabel, audio;
export function buzz() {
  if (!feel.haptics) return;
  if (navigator.vibrate) { navigator.vibrate(10); return; }
  // Some iOS Safari versions give a tick when a native switch changes. There is no official iPhone API.
  if (!hapticLabel) { hapticLabel = document.createElement('label'); hapticLabel.className = 'vh'; hapticLabel.setAttribute('aria-hidden', 'true'); hapticLabel.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.append(hapticLabel); }
  hapticLabel.click();
}
export function chime(notes) {
  if (!feel.sound) return;
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); notes.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .09; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .52); }); } catch { /* sound is optional */ }
}
