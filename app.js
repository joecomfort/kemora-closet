// Shared by the shop and the Shop Manager.
const LIVE_URL = 'https://script.google.com/macros/s/AKfycbyK5_cYjiDSkhy03pNmNmAPyZ-IEEgPiNi9n55-dvIoFWy18n2niqmhgjejOe8gUoYGtw/exec'; // The web app address from Apps Script. It ends in /exec
const API_URL = location.hostname === 'localhost' ? '/api' : LIVE_URL;
const $ = id => document.getElementById(id);
const naira = n => (n < 0 ? '-' : '') + '₦' + Math.abs(Math.round(Number(n || 0))).toLocaleString('en-NG');
const el = (tag, props = {}, ...kids) => {
  const { attrs, ...rest } = props, e = Object.assign(document.createElement(tag), rest);
  for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
  e.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== '' && k !== false));
  return e;
};
const p = (textContent, className = '') => el('p', { textContent, className });
const h = (tag, textContent) => el(tag, { textContent, tabIndex: -1 });
const button = (textContent, onclick, className = 'main') => el('button', { type: 'button', textContent, onclick, className });
const link = (textContent, href, className = 'main') => el('a', { textContent, href, className, ...(/^https:/.test(href) ? { target: '_blank', rel: 'noopener' } : {}) });
const tell = (kind, title, text) => el('div', { className: 'tell ' + kind }, title && el('strong', { textContent: title }), text);
const field = (label, input, hint) => el('label', {}, label, hint && el('span', { className: 'small', textContent: hint }), Object.assign(input, { className: 'field' }));
const tick = (text, checked = false, extra = {}) => { const box = el('input', { type: 'checkbox', checked, ...extra }); return { box, row: el('label', { className: 'tick' }, box, el('span', { textContent: text })) }; };
const sum = (...rows) => el('dl', { className: 'sum' }, rows.filter(Boolean).map(([k, v, c]) => el('div', { className: c || '' }, el('dt', { textContent: k }), el('dd', { textContent: v }))));
const choose = (options, value) => { const s = el('select'); s.append(...options.map(o => Array.isArray(o) ? new Option(o[1], o[0]) : new Option(o, o))); if (value !== undefined) s.value = value; return s; };
const sayDay = (day, o) => new Date(day * 864e5).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const longDay = day => sayDay(day, { weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = day => sayDay(day, { weekday: 'short', day: 'numeric', month: 'short' });
const sayTime = m => (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (m < 720 ? ' AM' : ' PM');
const isoDay = day => new Date(day * 864e5).toISOString().slice(0, 10);
const dayFrom = iso => iso ? Date.parse(iso) / 864e5 : NaN;
const clock = ms => sayTime(Math.floor(ms / 60000 + 60) % 1440);
const today = () => Math.floor((Date.now() + 3600000) / 864e5); // Lagos is always one hour ahead of GMT
const plural = (n, word, many) => n + ' ' + (n === 1 ? word : many || word + 's');
const wa = (number, text) => 'https://wa.me/' + number + (text ? '?text=' + encodeURIComponent(text) : '');
let noteTimer;
function note(text) { clearTimeout(noteTimer); $('note').textContent = text; $('note').hidden = false; noteTimer = setTimeout(() => { $('note').hidden = true; }, 6000); }

async function ask(action, args, pin) {
  let res;
  try {
    res = await fetch(API_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, args, ...(pin ? { pin } : {}) }) });
    res = await res.json();
  } catch (e) { throw Object.assign(new Error('No answer. Check your network and try again.'), { lost: true }); }
  if (!res.ok) throw Object.assign(new Error(res.error), { refresh: res.refresh });
  return res.result;
}
/** Runs a job from a button: shows that it is working, stops double taps, and shows any error beside it. */
async function working(btn, error, words, job) {
  const old = btn.textContent;
  error.textContent = ''; btn.disabled = true; btn.textContent = words;
  try { return await job(); } catch (e) { error.textContent = e.message; error.scrollIntoView({ block: 'nearest' }); if (e.refresh) return e; } finally { btn.disabled = false; btn.textContent = old; }
}
const errorLine = () => el('p', { className: 'err', attrs: { role: 'alert' } });
/** Makes a picture small enough to send on a weak network. Returns base64 JPEG. */
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('That file is not a picture. Send a screenshot or photo.'); }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .75).split(',')[1];
}
const bankBox = (bank, amount) => bank ? el('div', {}, sum(['Bank', bank.bank], ['Account number', bank.number], ['Account name', bank.name], ['Amount', naira(amount), 'all']), button('Copy account number', async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(bank.number); b.textContent = 'Copied'; } catch (x) { b.textContent = bank.number; } }, 'other')) : tell('warn', 'Message us for the bank details', 'They are not on this page yet.');

// SIZE RULE START (the same words are in Kemora.gs; a test compares them)
/** chart: smallest size first, each with the biggest bust, waist and hips it fits. 0 means that part does not matter. */
function findSize(chart, body) {
  const parts = ['bust', 'waist', 'hips'].filter(k => chart.some(c => c[k] > 0)), need = parts.filter(k => !(body && body[k] > 0));
  if (!parts.length) return { state: 'unmeasured' };
  if (need.length) return { state: 'missing', need: need };
  const sizes = chart.map(c => ({ size: c.size, small: parts.filter(k => c[k] > 0 && body[k] > c[k]) })), best = sizes.findIndex(c => !c.small.length);
  if (best < 0) return { state: 'none', sizes: sizes };
  const spare = Math.min.apply(null, parts.filter(k => chart[best][k] > 0).map(k => chart[best][k] - body[k]));
  return { state: 'fits', size: chart[best].size, roomier: chart[best + 1] ? chart[best + 1].size : '', loose: spare > 3, sizes: sizes };
}
// SIZE RULE END

// ---- drawings, shown until a style has real photos
const CLOTH = { black: '#26211F', white: '#FBFAF6', cream: '#EFE3CB', wine: '#6E1A2E', emerald: '#0F6B52', green: '#2F7A4B', brown: '#7B5136', 'royal blue': '#2546A8', blue: '#2F62C4', pink: '#E08BA6', mustard: '#D7A12A', yellow: '#EFC62F', red: '#B9252B', orange: '#DD6B2A', purple: '#6A3E92', lilac: '#B7A0D6', grey: '#8E8C8A', ash: '#A9A7A4', nude: '#D9B79B', gold: '#C49A3A', silver: '#C4C6C9', navy: '#1D2A4D' };
const clothOf = name => CLOTH[String(name).toLowerCase()] || Object.entries(CLOTH).find(([k]) => String(name).toLowerCase().includes(k))?.[1] || '';
const SHAPES = {
  Dress: '<path d="M76 40l10-14M124 40l-10-14" class="l"/><path d="M76 40q24 14 48 0l8 40-10 34 30 122q-52 16-104 0l30-122-10-34z"/><path d="M78 114q22 6 44 0" class="s"/><path d="M84 130l-14 104M116 130l14 104M100 132v110" class="s"/>',
  Slim: '<path d="M80 34l6-14M120 34l-6-14" class="l"/><path d="M80 34q20 16 40 0l8 40-8 34 12 40-10 84H78l-10-84 12-40-8-34z"/><path d="M80 108q20 6 40 0M112 232l4-40" class="s"/>',
  Mini: '<path d="M78 58l8-14M122 58l-8-14" class="l"/><path d="M78 58q22 14 44 0l8 34-9 34 25 78q-46 14-92 0l25-78-9-34z"/><path d="M79 126q21 6 42 0M88 66l2 58M112 66l-2 58M100 66v60" class="s"/>',
  Gown: '<path d="M78 34q22 18 44 0l54 40-8 60-26-8 14 112H44l14-112-26 8-8-60z"/><path d="M86 38q14 40 14 52 0-12 14-52M62 132l4 100M138 132l-4 100" class="s"/>',
  Top: '<path d="M74 60q26 18 52 0l30 14 22 58-26 10-14-30 2 82q-40 10-80 0l2-82-14 30-26-10 22-58z"/><path d="M62 112l2-34M138 112l-2-34" class="s"/>',
  Skirt: '<path d="M70 62h60l30 158q-60 16-120 0z"/><path d="M70 62h60v14H70z" class="s"/><path d="M80 78l-18 146M94 78l-7 150M108 78l7 150M121 78l18 146" class="s"/>',
  Trousers: '<path d="M66 44h68l22 192h-46l-10-128-10 128H44z"/><path d="M66 44h68v14H66z" class="s"/><path d="M80 60l-12 172M120 60l12 172M100 58v50" class="s"/>',
  Jacket: '<path d="M78 46l22 40 22-40 34 16 16 128-26 4-10-72v96H64v-96l-10 72-26-4L44 62z"/><path d="M78 46L70 76l30 54 30-54-8-30M100 130v88" class="s"/><path d="M74 168h16M110 168h16" class="s"/><circle cx="106" cy="144" r="2.5" class="d"/><circle cx="106" cy="164" r="2.5" class="d"/>',
  Set: '<path d="M76 34q24 14 48 0l26 12 14 46-22 6-10-22v44H68V76L58 98l-22-6 14-46z"/><path d="M100 42v78" class="s"/><path d="M68 132h64l18 106h-40l-10-66-10 66H50z"/><path d="M68 132h64v10H68z" class="s"/>',
  Shoes: '<path d="M40 122q26 34 66 44 40 8 54 22v14H98q-30-22-46-24l-4 40h-8z"/><path d="M52 178q30 2 54-12" class="s"/>', Bag: '<path d="M70 104q0-54 30-54t30 54" class="l"/><path d="M50 104h100l12 104H38z"/><path d="M46 132h108" class="s"/>',
  Other: '<path d="M100 74v-10q14-4 12-16t-14-10-12 12M100 74l72 58q4 12-8 12H36q-12 0-8-12z" class="l"/>',
};
/** A plain drawing of the garment in its real colour. */
function sketch(category, colour, name = '') {
  const shape = category !== 'Dress' ? category : /boubou|gown|kaftan|maxi/i.test(name) ? 'Gown' : /mini|party/i.test(name) ? 'Mini' : /slip|midi|bodycon/i.test(name) ? 'Slim' : category;
  const box = el('div', { className: 'sketch', attrs: { role: 'img', 'aria-label': 'Drawing of a ' + String(colour).toLowerCase() + ' ' + String(category).toLowerCase() } }), fill = clothOf(colour), dark = !fill || ['#26211F', '#6E1A2E', '#1D2A4D', '#0F6B52', '#2546A8'].includes(fill);
  box.innerHTML = '<svg viewBox="0 0 200 260" aria-hidden="true"><defs><pattern id="print" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 0h26v26H0z" fill="#1F5D8C"/><circle cx="13" cy="13" r="9" fill="#E9A32B"/><circle cx="13" cy="13" r="4" fill="#B0301F"/><path d="M0 0l5 5M26 0l-5 5M0 26l5-5M26 26l-5-5" stroke="#F3E6C8" stroke-width="2.5"/></pattern></defs><g fill="' + (fill || 'url(#print)') + '" class="' + (dark ? 'dark' : '') + '">' + (SHAPES[shape] || SHAPES.Other) + '</g></svg>';
  return box;
}
function picture(url, category, colour, alt) { return url ? el('img', { className: 'shot', src: url, alt, loading: 'lazy', onerror() { this.replaceWith(sketch(category, colour, alt)); } }) : sketch(category, colour, alt); }
const swatch = colour => { const i = el('i', { className: 'swatch' }), c = clothOf(colour); if (c) i.style.background = c; else i.classList.add('print'); return i; };
