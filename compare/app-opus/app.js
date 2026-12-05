/*
 * PenLens app UI draft: state, rendering and interactions. Plain JS, no framework.
 * Everything here runs in the browser on synthetic local data. It never calls an AI provider, Google Drive,
 * the microphone or a native exporter; where the app would, the review frame (outside the product) says so.
 */
(function () {
'use strict';

const STR = window.PL_STRINGS, PROMPTS = window.PL_PROMPTS;
const LS_KEY = 'penlens-opus-app-draft-v1';
const NOW = Date.now(), MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = p => (p || 'id') + Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));

let S;            // persisted state
const R = {       // runtime-only state
  k: 1, sel: null, range: null, clip: null, hits: [], hit: 0, searching: false, query: '',
  sending: null, recTimer: null, visibleSlot: null, editingTb: null, drag: null, zoomFlash: 0,
  pmPick: false, pmPicked: new Set(), undo: {}, redo: {}, listOpen: false, turnFocus: null, placeBusy: false,
  macFull: false    // the Mac's ⋮ › 전체 화면 is the window's own full screen (NoteScreen.swift toggleFullScreen)
};

/* ============================== strings ============================== */
function t(key, vars) {
  const lang = S ? S.lang : 'ko';
  let v = STR[lang][key];
  if (v === undefined) v = STR.ko[key];
  if (v === undefined) return key;
  if (typeof v === 'object') { const n = vars && vars.n; v = (n === 1 ? v.one : v.other) || v.other; }
  if (vars) v = v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return v;
}
const loc = () => (S.lang === 'ko' ? 'ko-KR' : 'en-US');
function timeLabel(ms) {
  const d = new Date(ms), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(loc(), { month: 'short', day: 'numeric' });
  return d.toLocaleDateString(loc(), { year: 'numeric', month: 'short', day: 'numeric' });
}
function stamp(ms, lang) {
  const d = new Date(ms), l = lang || S.lang, hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
  if (l === 'ko') return `${d.getMonth() + 1}월 ${d.getDate()}일 ${hh}:${mm}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${hh}:${mm}`;
}
function clockText(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

/* ============================== icons (Lucide shapes, the set the app ships) ============================== */
const I = {
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>', 'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>', 'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  'panel-left': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  'bookmark-on': '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" fill="currentColor"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  stop: '<rect width="12" height="12" x="6" y="6" rx="2" fill="currentColor"/>',
  'book-open': '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>',
  wand: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  keyboard: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.01"/><path d="M10 8h.01"/><path d="M14 8h.01"/><path d="M18 8h.01"/><path d="M8 12h.01"/><path d="M12 12h.01"/><path d="M16 12h.01"/><path d="M7 16h10"/>',
  pen: '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
  highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  eraser: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
  lasso: '<path d="M7 22a5 5 0 0 1-2-4"/><path d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1"/><path d="M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
  'pen-star': '<path d="M3 21h5"/><path d="M14.2 3.8a1.6 1.6 0 0 1 2.3 2.3L7.5 15.1 4 16l.9-3.5z"/><path d="m18.5 13 1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2.1 1.1.4-2.3-1.7-1.6 2.3-.3z"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".6" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".6" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".6" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".6" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
  shapes: '<path d="M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'toolbar-edit': '<circle cx="7" cy="7" r="2.6"/><circle cx="17" cy="7" r="2.6"/><circle cx="7" cy="17" r="2.6"/><circle cx="17" cy="17" r="1.6"/><path d="M17 12.6v1.2M17 20.2v1.2M12.6 17h1.2M20.2 17h1.2"/>',
  'file-plus': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6"/><path d="M12 18v-6"/>',
  'copy-plus': '<path d="M15 12v6"/><path d="M12 15h6"/><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  'file-down': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  minimize: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  window: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>',
  clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  'image-plus': '<path d="M16 5h6"/><path d="M19 2v6"/><path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/><circle cx="9" cy="9" r="2"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  textbox: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8h8"/><path d="M12 8v9"/>',
  captions: '<rect width="18" height="14" x="3" y="5" rx="2"/><path d="M7 15h4M15 15h2M7 11h2M13 11h4"/>',
  'scan-text': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8h8"/><path d="M7 12h10"/><path d="M7 16h6"/>',
  'scan-line': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  type: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
  notebook: '<path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9.5 8h5"/><path d="M9.5 12H16"/><path d="M9.5 16H14"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  send: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  sticky: '<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  locate: '<path d="M2 12h3M19 12h3M12 2v3M12 19v3"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  'folder-plus': '<path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  'folder-input': '<path d="M2 9V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1"/><path d="M2 13h10"/><path d="m9 16 3-3-3-3"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  library: '<rect width="8" height="18" x="3" y="3" rx="1"/><path d="M7 3v18"/><path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z"/>',
  'file-input': '<path d="M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M2 15h10"/><path d="m9 18 3-3-3-3"/>',
  sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  'square-check': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>',
  restore: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  updown: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  paste: '<path d="M15 2H9a1 1 0 0 0-1 1v2c0 .6.4 1 1 1h6c.6 0 1-.4 1-1V3c0-.6-.4-1-1-1Z"/><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2M16 4h2a2 2 0 0 1 2 2v2M11 14h10"/><path d="m17 10 4 4-4 4"/>',
  'zoom-in': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/><path d="M11 8v6"/><path d="M8 11h6"/>',
  'zoom-out': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/><path d="M8 11h6"/>',
  'square-dashed': '<path d="M5 3a2 2 0 0 0-2 2"/><path d="M19 3a2 2 0 0 1 2 2"/><path d="M21 19a2 2 0 0 1-2 2"/><path d="M5 21a2 2 0 0 1-2-2"/><path d="M9 3h1"/><path d="M9 21h1"/><path d="M14 3h1"/><path d="M14 21h1"/><path d="M3 9v1"/><path d="M21 9v1"/><path d="M3 14v1"/><path d="M21 14v1"/>',
  grip: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  bold: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>',
  italic: '<path d="M19 4h-9"/><path d="M14 20H5"/><path d="M15 4 9 20"/>',
  'align-left': '<path d="M21 6H3"/><path d="M15 12H3"/><path d="M17 18H3"/>',
  'align-center': '<path d="M21 6H3"/><path d="M17 12H7"/><path d="M19 18H5"/>',
  'align-right': '<path d="M21 6H3"/><path d="M21 12H9"/><path d="M21 18H7"/>',
  'to-top': '<path d="M5 3h14"/><path d="m18 13-6-6-6 6"/><path d="M12 7v14"/>',
  'to-end': '<path d="M12 17V3"/><path d="m6 11 6 6 6-6"/><path d="M19 21H5"/>',
  reply: '<path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  handwriting: '<path d="M3 18c2.5-.5 3.5-4.5 5.5-4.5s1 3.5 3 3.5 2.2-2.6 4-2.6"/><path d="m15.5 3.5 4 4-7.5 7.5H8v-4z"/>',
  wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/>',
  'sidebar-r': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/>'
};
function ic(name, cls) { return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[name] || ''}</svg>`; }

/* ============================== synthetic page content ============================== */
// Pages are drawn as SVG in page units (1000 wide). Text is real SVG text, so in-note search and
// "글자 읽기" can find it; handwriting is stroke data that the pen, eraser and lasso edit.
const SERIF = 'class="pt"', SANS = 'class="pt-sans"';
function T(x, y, s, txt, extra) { return `<text ${extra && extra.sans ? SANS : SERIF} x="${x}" y="${y}" font-size="${s}"${extra && extra.attrs ? ' ' + extra.attrs : ''}>${txt}</text>`; }
function sigPage(n) {
  const foot = `<text ${SANS} x="80" y="712" font-size="15" fill="#8a91a0">Signals and Systems · Lecture 18</text><text ${SANS} x="920" y="712" font-size="15" text-anchor="end" fill="#8a91a0">${n}</text>`;
  const head = (h) => T(80, 118, 40, h) + '<line x1="80" y1="146" x2="920" y2="146" stroke="#1e2230" stroke-width="1.2"/>';
  if (n === 1) return T(80, 176, 20, 'SIGNALS AND SYSTEMS', { attrs: 'letter-spacing="4" fill="#6b7280"' }) +
    T(80, 268, 66, 'Chapter 9') + T(80, 342, 46, 'The Laplace Transform', { attrs: 'font-style="italic"' }) +
    '<line x1="80" y1="386" x2="920" y2="386" stroke="#1e2230" stroke-width="1.4"/>' +
    T(80, 440, 24, '9.1 Definition · 9.2 Region of convergence · 9.3 Inverse transform') +
    T(80, 482, 24, '9.4 Properties · 9.5 Stability and the s-plane · 9.6 Frequency response') + foot;
  if (n === 2) {
    const rows = [['1. The Laplace transform', '9.1'], ['2. Region of convergence', '9.2'], ['3. The inverse transform', '9.3'], ['4. Properties', '9.4'], ['5. Stability and the s-plane', '9.5'], ['6. Frequency response', '9.6'], ['7. Worked examples', '9.7']];
    return head('Contents') + rows.map((r, i) => T(90, 214 + i * 64, 28, r[0]) + `<text ${SERIF} x="910" y="${214 + i * 64}" font-size="26" text-anchor="end" fill="#6b7280">${r[1]}</text><line x1="80" y1="${234 + i * 64}" x2="920" y2="${234 + i * 64}" stroke="#e3e5ea" stroke-width="1"/>`).join('') + foot;
  }
  if (n === 3) return head('9.1  Definition') +
    T(80, 210, 26, 'For a signal x(t), the bilateral Laplace transform is') +
    `<text ${SERIF} x="500" y="300" font-size="44" text-anchor="middle" font-style="italic">X(s) = ∫ x(t) e<tspan dy="-18" font-size="28">−st</tspan><tspan dy="18"> dt</tspan></text>` +
    T(80, 384, 26, 'where s = σ + jω is a complex variable.') +
    T(80, 428, 26, 'On the line s = jω it reduces to the Fourier transform X(jω).') +
    T(80, 520, 24, 'The ROC is part of the answer: the same X(s) with a') +
    T(80, 556, 24, 'different region of convergence is a different signal.') +
    // ROC sketch
    '<g transform="translate(640 470)"><rect x="70" y="0" width="210" height="200" fill="#e9eefc"/><line x1="0" y1="100" x2="280" y2="100" stroke="#1e2230" stroke-width="1.5"/><line x1="140" y1="0" x2="140" y2="200" stroke="#1e2230" stroke-width="1.5"/><line x1="70" y1="0" x2="70" y2="200" stroke="#364d9b" stroke-width="1.5" stroke-dasharray="6 5"/>' +
    `<text ${SANS} x="276" y="92" font-size="16" text-anchor="end">Re(s)</text><text ${SANS} x="148" y="16" font-size="16">Im(s)</text><text ${SANS} x="74" y="192" font-size="16" fill="#364d9b">Re(s) &gt; −a</text></g>` + foot;
  if (n === 4) return head('9.5  Stability and the s-plane') +
    T(80, 204, 26, 'A causal LTI system is BIBO-stable if and only if') +
    T(80, 244, 26, 'all poles of H(s) lie in the open left half-plane.') +
    `<text ${SERIF} x="80" y="324" font-size="34" font-style="italic">H(s) = (s + 3) / ((s + 1)² + 4)</text>` +
    T(80, 420, 24, 'Poles: s = −1 ± 2j') + T(80, 462, 24, 'Zero: s = −3') + T(80, 520, 24, 'Re(poles) = −1 &lt; 0  ⇒  stable') +
    '<g transform="translate(560 340)"><rect x="0" y="0" width="190" height="300" fill="#eef7f0"/><line x1="0" y1="150" x2="360" y2="150" stroke="#1e2230" stroke-width="1.5"/><line x1="190" y1="0" x2="190" y2="300" stroke="#1e2230" stroke-width="1.5"/>' +
    '<path d="M132 38l20 20M152 38l-20 20M132 242l20 20M152 242l-20 20" stroke="#c0392b" stroke-width="3"/><circle cx="52" cy="150" r="9" fill="none" stroke="#364d9b" stroke-width="3"/>' +
    `<text ${SANS} x="352" y="140" font-size="16" text-anchor="end">σ</text><text ${SANS} x="198" y="18" font-size="16">jω</text><text ${SANS} x="160" y="36" font-size="15">−1+2j</text><text ${SANS} x="160" y="290" font-size="15">−1−2j</text><text ${SANS} x="30" y="180" font-size="15">−3</text><text ${SANS} x="8" y="292" font-size="15" fill="#2e7d5b">left half-plane</text></g>` + foot;
  if (n === 5) {
    const pts = []; for (let i = 0; i <= 60; i++) { const w = i / 10; const m = Math.sqrt(9 + w * w) / Math.sqrt((5 - w * w) ** 2 + 4 * w * w); pts.push(`${(130 + w * 128).toFixed(1)} ${(620 - m * 440).toFixed(1)}`); }
    return head('9.6  Frequency response |H(jω)|') +
      '<line x1="130" y1="620" x2="900" y2="620" stroke="#1e2230" stroke-width="1.5"/><line x1="130" y1="200" x2="130" y2="620" stroke="#1e2230" stroke-width="1.5"/>' +
      `<path d="M${pts.join(' L')}" fill="none" stroke="#364d9b" stroke-width="3"/>` +
      `<line x1="${130 + 1.9 * 128}" y1="230" x2="${130 + 1.9 * 128}" y2="620" stroke="#9aa3b5" stroke-dasharray="5 5"/>` +
      `<text ${SANS} x="905" y="644" font-size="17" text-anchor="end">ω (rad/s)</text><text ${SANS} x="118" y="214" font-size="17" text-anchor="end">|H|</text>` +
      `<text ${SANS} x="${140 + 1.9 * 128}" y="244" font-size="16" fill="#364d9b">peak near ω ≈ 1.9</text>` +
      T(130, 676, 20, 'Fig. 9.4  Magnitude response of H(s) = (s + 3)/(s² + 2s + 5)', { attrs: 'fill="#4b5263"' });
  }
  return head('Example 9.3') + T(80, 214, 27, 'Find x(t) for') +
    `<text ${SERIF} x="120" y="290" font-size="34" font-style="italic">X(s) = (s + 3) / ((s + 1)(s + 2)),   Re(s) &gt; −1</text>` +
    T(80, 366, 24, 'Hint: write X(s) = A/(s + 1) + B/(s + 2) and match coefficients.') +
    Array.from({ length: 5 }, (_, i) => `<line x1="80" y1="${450 + i * 48}" x2="920" y2="${450 + i * 48}" stroke="#e3e5ea" stroke-width="1"/>`).join('') + foot;
}
function econPage(n) {
  const titles = ['수요와 공급', '수요의 변화', '공급의 변화', '시장 균형', '가격 탄력성'];
  let s = `<text ${SANS} x="70" y="96" font-size="34" font-weight="600">04 ${titles[n - 1]} (${n}/5)</text><line x1="70" y1="122" x2="930" y2="122" stroke="#8792a8" stroke-width="2"/>`;
  if (n === 5) return s + `<text ${SANS} x="90" y="210" font-size="26">탄력성 E = (ΔQ/Q) ÷ (ΔP/P)</text><text ${SANS} x="90" y="270" font-size="24">E &gt; 1 탄력적 · E = 1 단위 탄력적 · E &lt; 1 비탄력적</text><text ${SANS} x="90" y="330" font-size="24">값을 올리면: 탄력적이면 매출 감소, 비탄력적이면 매출 증가</text>`;
  s += `<text ${SANS} x="90" y="190" font-size="24">수요: 가격이 오르면 수요량이 줄어요</text><text ${SANS} x="90" y="232" font-size="24">공급: 가격이 오르면 공급량이 늘어요</text>`;
  const shiftD = n === 2 ? 60 : 0, shiftS = n === 3 ? -60 : 0;
  s += '<g transform="translate(140 280)"><line x1="0" y1="0" x2="0" y2="400" stroke="#8792a8" stroke-width="2"/><line x1="0" y1="400" x2="720" y2="400" stroke="#8792a8" stroke-width="2"/>' +
    `<text ${SANS} x="-28" y="10" font-size="22">P</text><text ${SANS} x="730" y="408" font-size="22">Q</text>` +
    `<line x1="${40 + shiftD}" y1="30" x2="${600 + shiftD}" y2="370" stroke="#2f6fe0" stroke-width="4"/><text ${SANS} x="${606 + shiftD}" y="384" font-size="20">D${shiftD ? "'" : ''}</text>` +
    `<line x1="${60 + shiftS}" y1="370" x2="${620 + shiftS}" y2="30" stroke="#c0392b" stroke-width="4"/><text ${SANS} x="${626 + shiftS}" y="30" font-size="20">S${shiftS ? "'" : ''}</text>` +
    '<circle cx="330" cy="200" r="7" fill="#1e2230"/><line x1="0" y1="200" x2="330" y2="200" stroke="#8792a8" stroke-dasharray="8 6" stroke-width="2"/><line x1="330" y1="200" x2="330" y2="400" stroke="#8792a8" stroke-dasharray="8 6" stroke-width="2"/>' +
    `<text ${SANS} x="342" y="190" font-size="22">E</text></g>`;
  return s;
}
function heatPage(n) {
  const topics = ['전도와 푸리에 법칙', '열전도율', '평판의 정상 전도', '열저항', '복합 벽', '원통 벽', '구형 벽', '접촉 저항', '내부 발열', '핀(fin)', '핀 효율', '정리와 예제'];
  let s = `<text ${SERIF} x="80" y="104" font-size="34">4.${n}  ${topics[n - 1]}</text><line x1="80" y1="128" x2="920" y2="128" stroke="#1e2230" stroke-width="1.2"/>`;
  if (n === 1) {
    s += `<text ${SERIF} x="80" y="200" font-size="25">열은 온도가 높은 곳에서 낮은 곳으로 흐른다.</text><text ${SERIF} x="500" y="290" font-size="40" font-style="italic" text-anchor="middle">q = −k · dT / dx</text>` +
      `<text ${SERIF} x="80" y="370" font-size="23">q: 열유속 [W/m²], k: 열전도율 [W/(m·K)]</text>` +
      '<g transform="translate(560 420)"><rect x="80" y="0" width="120" height="220" fill="#f6e3d4" stroke="#1e2230" stroke-width="1.5"/><path d="M20 110h50M210 110h50" stroke="#c0392b" stroke-width="3"/><path d="m60 100 10 10-10 10M250 100l10 10-10 10" fill="none" stroke="#c0392b" stroke-width="3"/>' +
      `<text ${SANS} x="40" y="20" font-size="18">T₁</text><text ${SANS} x="226" y="20" font-size="18">T₂</text><text ${SANS} x="128" y="246" font-size="18">L</text></g>`;
  } else {
    s += `<text ${SERIF} x="80" y="200" font-size="24">${n === 4 ? '평판의 열저항 R = L / (kA)' : '정상 상태, 1차원 전도를 가정한다.'}</text>` +
      Array.from({ length: 6 }, (_, i) => `<rect x="80" y="${250 + i * 64}" width="${560 + ((n * 37 + i * 53) % 260)}" height="14" rx="7" fill="#eceef3"/>`).join('');
  }
  return s;
}
function laPage(n) {
  return `<text ${SERIF} x="80" y="110" font-size="36">${n === 1 ? 'Eigenvalues and Eigenvectors' : 'Section 5.' + n}</text><line x1="80" y1="138" x2="920" y2="138" stroke="#1e2230" stroke-width="1.2"/>` +
    `<text ${SERIF} x="500" y="300" font-size="48" font-style="italic" text-anchor="middle">A v = λ v</text><text ${SERIF} x="80" y="420" font-size="24">det(A − λI) = 0 gives the characteristic polynomial.</text>`;
}
function paperBG(pg, tpl) {
  const lines = [];
  if (tpl === 'lines') for (let y = 150; y < pg.h - 60; y += 54) lines.push(`<line x1="60" y1="${y}" x2="${pg.w - 60}" y2="${y}" stroke="#dfe4ee" stroke-width="1.4"/>`);
  if (tpl === 'grid') { for (let y = 60; y < pg.h; y += 40) lines.push(`<line x1="0" y1="${y}" x2="${pg.w}" y2="${y}" stroke="#eceff5" stroke-width="1"/>`); for (let x = 60; x < pg.w; x += 40) lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${pg.h}" stroke="#eceff5" stroke-width="1"/>`); }
  return lines.join('');
}
function pageBG(note, pg) {
  const src = pg.src || {};
  let inner = '';
  if (src.t === 'sig') inner = sigPage(src.n); else if (src.t === 'econ') inner = econPage(src.n);
  else if (src.t === 'heat') inner = heatPage(src.n); else if (src.t === 'la') inner = laPage(src.n);
  else inner = paperBG(pg, src.tpl || note.template || 'plain');
  return `<rect width="${pg.w}" height="${pg.h}" fill="${pg.paper || '#fff'}"/>` + inner;
}

/* ---- stroke data and drawing ---- */
const BRUSHES = ['ballpoint', 'fountain', 'pencil', 'brush', 'calligraphy'];
function mkStroke(kind, color, w, pts, brush, pressure) { return { id: uid('s'), k: kind, c: color, w, b: brush || 'ballpoint', pv: pressure !== false, p: pts }; }
function ellipsePts(cx, cy, rx, ry, start, turns, wob) {
  const out = []; const n = 64;
  for (let i = 0; i <= n; i++) { const a = start + (i / n) * Math.PI * 2 * turns; const j = 1 + wob * Math.sin(i * 0.9); out.push([cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j, 0.45 + 0.25 * Math.sin(i / n * Math.PI)]); }
  return out;
}
function linePts(x1, y1, x2, y2, n, wob) { const o = []; n = n || 16; for (let i = 0; i <= n; i++) { const f = i / n; o.push([x1 + (x2 - x1) * f, y1 + (y2 - y1) * f + Math.sin(f * 7) * (wob || 0), 0.4 + 0.3 * Math.sin(f * Math.PI)]); } return o; }
function scribble(x, y, len, seed) {
  const o = []; const loops = Math.max(2, Math.round(len / 16)); const n = loops * 10;
  for (let i = 0; i <= n; i++) { const f = i / n; const a = f * loops * Math.PI * 2; const r = 7 + 3 * Math.sin(seed + i * 0.7); o.push([x + f * len + Math.cos(a) * 5, y - Math.abs(Math.sin(a / 2)) * r * 1.6 + Math.sin(seed * 3 + f * 5) * 2, 0.5]); }
  return o;
}
function strokeWidth(s, pr, dx, dy) {
  let f = 1;
  if (s.pv) f = 0.5 + 1.0 * clamp(pr == null ? 0.5 : pr, 0, 1);
  if (s.b === 'fountain') f *= 0.85 + 0.35 * Math.abs(dx);
  else if (s.b === 'brush') f *= 0.6 + 0.9 * clamp(pr == null ? 0.5 : pr, 0, 1);
  else if (s.b === 'calligraphy') f = 0.25 + 0.95 * Math.abs(Math.sin(Math.atan2(dy, dx) - Math.PI / 4));
  else if (s.b === 'pencil') f *= 0.85;
  return Math.max(0.7, s.w * f);
}
const fmt = q => q[0].toFixed(1) + ' ' + q[1].toFixed(1);
function smooth(pts, move) {
  if (!pts.length) return '';
  let d = (move ? 'M' : 'L') + fmt(pts[0]);
  for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; d += 'Q' + fmt(pts[i]) + ' ' + fmt(m); }
  if (pts.length > 1) d += 'L' + fmt(pts[pts.length - 1]);
  return d;
}
function strokeD(s) {
  const p = s.p; if (!p || !p.length) return '';
  if (s.k === 'hl') return smooth(p, true);
  const n = p.length, L = [], Rr = [];
  let w0 = s.w / 2, wn = s.w / 2;
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const w = strokeWidth(s, p[i][2], dx, dy) / 2; if (i === 0) w0 = w; if (i === n - 1) wn = w;
    L.push([p[i][0] - dy * w, p[i][1] + dx * w]); Rr.push([p[i][0] + dy * w, p[i][1] - dx * w]);
  }
  const cap = (q, r) => `M${(q[0] - r).toFixed(1)} ${q[1].toFixed(1)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0`;
  if (n === 1) return cap(p[0], w0);
  return smooth(L, true) + smooth(Rr.slice().reverse(), false) + 'Z' + cap(p[0], w0) + cap(p[n - 1], wn);
}
function strokeSVG(s, live) {
  if (s.k === 'hl') return `<path data-id="${s.id}" d="${strokeD(s)}" fill="none" stroke="${s.c}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round" opacity=".38" style="mix-blend-mode:multiply"/>`;
  return `<path data-id="${s.id}" d="${strokeD(s)}" fill="${s.c}"${s.b === 'pencil' ? ' fill-opacity=".82"' : ''}/>`;
}
function inkSVG(pg) { const hl = pg.ink.filter(s => s.k === 'hl'), pen = pg.ink.filter(s => s.k !== 'hl'); return hl.map(s => strokeSVG(s)).join('') + pen.map(s => strokeSVG(s)).join(''); }
function tbThumbSVG(pg) {
  return (pg.tb || []).map(b => (b.text || '').split('\n').slice(0, 4).map((line, i) => `<text x="${b.x + 8}" y="${b.y + (b.size || 22) * (1.1 + i * 1.3)}" font-size="${b.size || 22}" fill="${b.color || '#1e2230'}" font-family="sans-serif">${esc(line)}</text>`).join('')).join('') +
    (pg.img || []).map(im => `<image href="${im.src}" x="${im.x}" y="${im.y}" width="${im.w}" height="${im.h}" preserveAspectRatio="xMidYMid meet"/>`).join('');
}
function thumbSVG(note, pg) { return `<svg viewBox="0 0 ${pg.w} ${pg.h}" aria-hidden="true">${pageBG(note, pg)}${inkSVG(pg)}${tbThumbSVG(pg)}</svg>`; }

/* ============================== sample library ============================== */
function newNoteTitle(ms, lang) { return (lang || 'ko') === 'ko' ? '노트 ' + stamp(ms, 'ko') : 'Note ' + stamp(ms, 'en'); }
function slides(t, count) { return Array.from({ length: count }, (_, i) => ({ slot: i + 1, src: { t, n: i + 1 }, w: 1000, h: 750, ink: [], tb: [], img: [] })); }
function sampleNotes() {
  const sig = slides('sig', 6);
  sig[2].ink = [
    mkStroke('pen', '#1447ff', 3.2, ellipsePts(500, 286, 300, 58, -2.6, 1.06, 0.015), 'ballpoint'),
    mkStroke('pen', '#1447ff', 2.8, linePts(390, 392, 640, 394, 18, 1.2), 'ballpoint'),
    mkStroke('pen', '#1447ff', 2.8, linePts(800, 300, 860, 470, 12, 1), 'ballpoint'),
    mkStroke('pen', '#1447ff', 2.8, [[842, 446, .5], [860, 470, .6], [868, 442, .5]], 'ballpoint')
  ];
  sig[2].tb = [{ id: 'tb-roc', x: 600, y: 150, w: 380, text: 'ROC도 꼭 같이 쓰기! (시험에 나옴)', size: 20, color: '#1447ff', bold: true, align: 'left' }];
  sig[3].ink = [
    mkStroke('hl', '#ffd43b', 26, linePts(84, 236, 620, 236, 20, 0.4), 'ballpoint', false),
    mkStroke('pen', '#ff3636', 3.4, [[400, 520, .4], [416, 536, .6], [446, 498, .7]], 'ballpoint'),
    mkStroke('pen', '#ff3636', 3, ellipsePts(692, 388, 34, 30, 0, 1.05, 0.03), 'ballpoint')
  ];
  sig[3].tb = [{ id: 'tb-st', x: 92, y: 560, w: 420, text: 'Re(s) < 0 → 감쇠 → 안정', size: 24, color: '#ff3636', bold: false, align: 'left' }];
  const econ = slides('econ', 5);
  econ[0].ink = [mkStroke('pen', '#ff3636', 3, ellipsePts(470, 480, 40, 36, 0, 1.06, 0.03), 'ballpoint'), mkStroke('hl', '#ffd43b', 22, linePts(92, 184, 520, 184, 16, .3), 'ballpoint', false)];
  const heat = slides('heat', 12);
  heat[0].ink = [mkStroke('pen', '#252525', 2.6, linePts(330, 300, 680, 302, 16, .8), 'fountain')];
  const meet = Array.from({ length: 3 }, (_, i) => ({ slot: i + 1, src: { tpl: 'lines' }, w: 1000, h: 1294, ink: [], tb: [], img: [] }));
  meet[0].tb = [{ id: 'tb-m', x: 80, y: 70, w: 600, text: '세미나 회의 — 실험 계획', size: 30, color: '#202431', bold: true, align: 'left' }];
  let seed = 1;
  for (let row = 0; row < 9; row++) { let x = 84; const y = 196 + row * 54; while (x < 820) { const len = 50 + ((seed * 37) % 90); if (x + len > 900) break; meet[0].ink.push(mkStroke('pen', row === 3 ? '#1447ff' : '#252525', 2.4, scribble(x, y, len, seed), 'ballpoint')); x += len + 26; seed++; } }
  for (let row = 0; row < 5; row++) { let x = 84; const y = 196 + row * 54; while (x < 700) { const len = 40 + ((seed * 29) % 80); meet[1].ink.push(mkStroke('pen', '#252525', 2.4, scribble(x, y, len, seed), 'ballpoint')); x += len + 24; seed++; } }
  const la = slides('la', 8);
  const blank = [{ slot: 1, src: { tpl: 'lines' }, w: 1000, h: 1294, ink: [], tb: [], img: [] }];
  const old = [{ slot: 1, src: { tpl: 'lines' }, w: 1000, h: 1294, ink: [mkStroke('pen', '#252525', 2.4, scribble(90, 200, 300, 7), 'ballpoint')], tb: [], img: [] }];
  return [
    { id: 'sig', title: '신호와 시스템 9장 — 라플라스 변환', kind: 'pdf', folder: '2학기 전공/신호와 시스템', modified: NOW - 38 * MIN, pages: sig, bookmarks: [4] },
    { id: 'blank', title: newNoteTitle(NOW - 2 * HOUR - 11 * MIN, 'ko'), kind: 'note', folder: '', modified: NOW - 2 * HOUR, pages: blank, bookmarks: [], template: 'lines' },
    { id: 'econ', title: '04 수요와 공급', kind: 'pdf', folder: '경제학원론', modified: NOW - DAY - 3 * HOUR, pages: econ, bookmarks: [] },
    { id: 'heat', title: '열전달 4주차 — 전도', kind: 'pdf', folder: '2학기 전공', modified: NOW - 4 * DAY, pages: heat, bookmarks: [1] },
    { id: 'meet', title: '세미나 회의 메모', kind: 'note', folder: '세미나', modified: NOW - 12 * DAY, pages: meet, bookmarks: [], template: 'lines' },
    { id: 'la', title: 'Linear Algebra — Eigenvalues', kind: 'pdf', folder: '', modified: NOW - 120 * DAY, pages: la, bookmarks: [], driveOnly: true },
    { id: 'old', title: '지난 학기 메모', kind: 'note', folder: '', modified: NOW - 200 * DAY, pages: old, bookmarks: [], trashed: NOW - 3 * DAY, template: 'lines' }
  ];
}
function sampleSessions() {
  const t0 = NOW - 70 * MIN;
  return [
    { id: 'c1', scope: 'sig', title: '4쪽 극점과 안정성', created: t0, turns: [
      { id: 'u1', question: '4쪽 극점 그림에서 이 시스템이 안정한 이유를 설명해 줘.', ctx: ['screen', 'note'], pageSlot: 4, source: 'sig', by: 'OpenAI · sample-model', at: t0 + 2 * MIN, status: 'complete',
        answer: '### 안정한 이유\n인과 LTI 시스템은 **모든 극점의 실수부가 0보다 작을 때**(왼쪽 반평면) BIBO 안정이에요. 그림의 극점은 $s = −1 ± 2j$라서 실수부가 $−1$이에요.\n\n- 극점 하나가 만드는 임펄스 응답 성분은 $e^{−t} cos 2t$처럼 시간이 지나면 0으로 줄어요.\n- 영점 $s = −3$은 안정성과 관계없고 응답의 모양만 바꿔요.\n\n| 극점 위치 | 임펄스 응답 | 판정 |\n|---|---|---|\n| 왼쪽 반평면 (Re < 0) | 감쇠 | 안정 |\n| 허수축 (Re = 0) | 지속 진동 | 불안정(한계 안정) |\n| 오른쪽 반평면 (Re > 0) | 발산 | 불안정 |' },
      { id: 'u2', question: '그럼 극점이 허수축 위에 있으면?', ctx: ['screen'], pageSlot: 4, source: 'sig', by: 'OpenAI · sample-model', at: t0 + 6 * MIN, status: 'complete', replyTo: 'u1',
        answer: '허수축 위의 **단순 극점**(예: $s = ±2j$)은 임펄스 응답에 $cos 2t$ 같은 성분을 남겨 진폭이 줄지 않아요. 같은 주파수의 사인파를 넣으면 출력이 계속 커질 수 있어서 **BIBO 안정이 아니에요.**\n\n같은 자리에 극점이 겹치면 $t·cos 2t$처럼 진폭이 시간에 비례해 커져 분명히 불안정합니다.' }
    ] },
    { id: 'c2', scope: 'sig', title: '9장 핵심 정리', created: t0 - 3 * HOUR, turns: [
      { id: 'u3', question: PROMPTS.ko.key, ctx: ['note', 'pdf'], pageSlot: 1, source: 'sig', by: 'Claude · sample-model', at: t0 - 3 * HOUR + MIN, status: 'complete',
        answer: '| 개념 | 식 | 기억할 점 |\n|---|---|---|\n| 라플라스 변환 | $X(s) = ∫ x(t) e^{−st} dt$ | ROC까지 적어야 신호가 정해짐 |\n| s 평면 | $s = σ + jω$ | $s = jω$에서 푸리에 변환 |\n| 안정성 | 모든 극점 Re < 0 | 인과 LTI 기준 |\n| 주파수 응답 | $H(jω)$ | 극점이 허수축에 가까울수록 봉우리 |' }
    ] },
    { id: 'c3', scope: 'econ', title: '수요와 공급 요약', created: NOW - DAY - 2 * HOUR, turns: [
      { id: 'u4', question: PROMPTS.ko.summary, ctx: ['screen', 'note'], pageSlot: 1, source: 'econ', by: 'OpenAI · sample-model', at: NOW - DAY - 2 * HOUR, status: 'complete',
        answer: '### 수요와 공급의 기본\n- 가격이 오르면 **수요량은 줄고** 공급량은 늘어요.\n- 두 곡선이 만나는 점 **E**가 시장 균형이에요.\n- 소득·선호가 바뀌면 수요 곡선 자체가 이동해요.' }
    ] },
    { id: 'c4', scope: 'heat', title: '전도 퀴즈', created: NOW - 4 * DAY, turns: [
      { id: 'u5', question: PROMPTS.ko.quiz, ctx: ['screen'], pageSlot: 1, source: 'heat', by: 'OpenAI · sample-model', at: NOW - 4 * DAY, status: 'interrupted',
        answer: '1. 푸리에 법칙 $q = −k · dT/dx$에서 음(−)의 부호가 뜻하는 것은?\n2. 열전도율 k의 단위를 쓰시오.' }
    ] }
  ];
}
// ToolbarConfig.ToolItem: DEFAULT is AI, FULLSCREEN, UNDO, REDO, FAVORITES, QUICK_COLOR, QUICK_SIZE, SHAPE, CANVAS_LOCK; FINGER is opt-in.
const TOOL_ITEMS = ['ai', 'fullscreen', 'undo', 'redo', 'favorites', 'color', 'size', 'shape', 'lock', 'finger'];
const DEFAULT_ITEMS = ['ai', 'fullscreen', 'undo', 'redo', 'favorites', 'color', 'size', 'shape', 'lock'];
function freshState() {
  return {
    v: 1, platform: 'tablet', lang: 'ko', compare: false, drawer: false,
    screen: 'library', back: 'library', macSettings: false, sync: 'auto',
    lib: { shelf: 'all', view: 'large', sort: 'recent', grouped: true, favTop: true, query: '', railShown: true },
    favorites: ['sig'],
    folders: ['2학기 전공', '2학기 전공/신호와 시스템', '경제학원론', '세미나'],
    notes: sampleNotes(), openId: null, views: {},
    ed: {
      tool: 'pen', before: 'pen', brush: 'ballpoint', color: '#252525', size: 0.6, pressure: true, opacity: 1,
      hlColor: '#ffd43b', hlSize: 3, eraserArea: false, eraserSize: 0.3, hlOnly: false,
      lassoRect: false, partial: true, keepRatio: true, shape: true, lock: false, finger: false,
      dock: 'top', collapsed: false, floatX: 0.5, items: DEFAULT_ITEMS.slice(),
      pens: [{ b: 'ballpoint', c: '#252525', s: 0.6 }, { b: 'fountain', c: '#1447ff', s: 0.6 }, { b: 'ballpoint', c: '#ff3636', s: 0.6 }, { b: 'pencil', c: '#2a3b66', s: 0.6 }, { hl: true, c: '#ffd43b', s: 3 }],
      quickColors: ['#252525', '#ff3636', '#1447ff', '#37d366', '#ffc000'], quickSizes: [0.3, 0.6, 1.2],
      railPref: { tablet: null, mac: null }, read: false, full: false, zoom: 1, layout: 'vertical',
      aiOpen: true, aiSide: 'right', aiWidth: { tablet: 400, mac: 380 }, textSize: 22, textColor: '#202431', textBold: false, textAlign: 'left'
    },
    chat: {
      sessions: sampleSessions(), cur: { sig: 'c1', econ: 'c3', heat: 'c4' }, shared: 'c1', perNote: true, allScope: false,
      drafts: {}, ctx: { screen: true, note: true, pdf: false, web: false, range: false }, provider: 'openai', model: 'sample-model',
      effort: 'auto', references: true, memos: [{ id: 'm1', text: '시험: 9.5 안정성 조건은 서술형으로 나옴', on: true }]
    },
    set: { section: 'language', uiLang: 'ko', speech: 'ko', translateTo: 'ko', screen: 'system', noteDark: true,
      providers: { openai: true, chatgpt: false, claude: true, gemini: false }, keepOpenAI: false, crypto: false, driveOnly: 3, autoUpdate: true, macTranscribe: true, webdavOpen: false,
      autoSync: true, idleSync: true, idleSeconds: 30, onLeave: true, onExit: true, onScreenOff: true, allowMobile: false },
    rec: null, dict: false
  };
}

/* ============================== persistence ============================== */
function load() {
  try { const raw = localStorage.getItem(LS_KEY); if (raw) { const v = JSON.parse(raw); if (v && v.v === 1) { const f = freshState(); for (const part of ['set', 'ed', 'lib', 'chat']) for (const k of Object.keys(f[part])) if (!(k in v[part])) v[part][k] = f[part][k]; return v; } } } catch (e) { /* ignore */ }
  return freshState();
}
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const copy = Object.assign({}, S, { rec: null, dict: false });
      let raw = JSON.stringify(copy);
      if (raw.length > 4.5e6) { copy.notes = clone(S.notes).map(n => (n.pages.forEach(p => { p.img = []; }), n)); raw = JSON.stringify(copy); }
      localStorage.setItem(LS_KEY, raw);
    } catch (e) { /* storage full or blocked: the draft keeps working in memory */ }
  }, 250);
}

/* ============================== review frame ============================== */
const CHANGES = [
  { n: 1, go: 'library', sel: '.brand',
    ko: ['앱 아이콘을 Juice 원본으로', '남색 사각형·렌즈 모서리·펜 (drawable/penlens.xml, mac/scripts/icon.swift, IconData "penlens")', '검정 바탕·흰 종이·펜 원본 SVG(opus/app-icon.svg)를 런처·Dock·서재 머리에 같은 모양으로'],
    en: ['Juice original app icon', 'Navy square with lens corners and a pen (drawable/penlens.xml, mac/scripts/icon.swift, IconData "penlens")', 'The original black square with white page and pen (opus/app-icon.svg) for launcher, Dock and library header'],
    src: 'app/src/main/res/drawable/penlens.xml · mac/scripts/icon.swift · mac/Sources/PenLens/IconData.swift',
    wip: { ko: '0.9.30 작업본에 반영(4c3c61e·3a6fa55): penlens.xml·icon.swift가 Juice 원본 188 단위 그림. 남은 것: Android 적응형 아이콘(전경·배경 분리)', en: 'Done in the 0.9.30 work branch (4c3c61e, 3a6fa55): penlens.xml and icon.swift draw the Juice 188-unit original. Left: an Android adaptive icon (separate foreground and background)' } },
  { n: 2, go: 'settings', sel: '[data-sec="language"]',
    ko: ['앱 언어 설정과 인식·번역 언어 분리', '앱 UI는 한국어 고정. 받아쓰기 언어는 받아쓰기 막대 메뉴, 번역할 언어는 번역 켜기 창에 따로 있음', '설정 › 언어: 앱 언어(시스템·한국어·English)와 받아쓰기·필기·OCR·번역 언어를 한곳에. 노트·대화 원문은 번역하지 않음'],
    en: ['App language, apart from recognition languages', 'The UI is Korean only. Dictation language lives in the dictation strip menu, translation target in the translate dialog', 'Settings › Language: app language (system · 한국어 · English) plus dictation, handwriting, OCR and translation languages. Notes and conversations are never translated'],
    src: 'ui/ConnectionScreen.kt make() sections · ui/LiveListening.kt LANGUAGE · ui/EditorScreen.kt translateSetup()',
    wip: { ko: '작업본: 화면 카드 안에 ‘앱 언어’(시스템·한국어·English, LocaleManager)와 ui.xml 한영 1,205개(복수형 16개 별도). Mac은 InterfaceLanguage가 macOS 언어를 따르고 고르는 화면은 없음', en: 'Work branch: ‘App language’ inside the Display card (system · 한국어 · English via LocaleManager) and 1,205 ko/en strings (plus 16 plurals) in ui.xml. The Mac’s InterfaceLanguage follows macOS with no picker yet' } },
  { n: 3, go: 'editor', sel: '[data-act="ai-toggle"]',
    ko: ['편집기 머리줄을 두 플랫폼 같은 순서로', 'Android: 쪽 배지·북마크·마이크·읽기·넣기·더보기. AI는 툴바에만 있어 읽기 모드(툴바 숨김)에서 열 곳이 없음. Mac: 북마크·읽기·AI·더보기, 쪽 배지·넣기 없음', '쪽 배지 · 북마크 · (태블릿) 녹음 · 읽기 · AI · 넣기 · 더보기. AI가 늘 보이고 Mac도 쪽 번호로 바로 이동·넣기 메뉴 사용'],
    en: ['One header order on both platforms', 'Android: page badge, bookmark, mic, reading, insert, more; AI only in the toolbar, so reading mode (toolbar hidden) has no AI. Mac: bookmark, reading, AI, more; no page badge or insert', 'Page badge · bookmark · (tablet) record · reading · AI · insert · more. AI is always reachable; the Mac gets go-to-page and the insert menu'],
    src: 'ui/EditorScreen.kt header() · mac/Sources/PenLens/NoteScreen.swift header',
    wip: { ko: '작업본(658f05d): Android 머리줄 ✦가 이 초안과 같은 자리에 들어감. Mac은 쪽 배지·넣기 메뉴 없음 그대로', en: 'Work branch (658f05d): the Android header gets ✦ in the same place as this draft. The Mac still has no page badge or insert menu' } },
  { n: 4, go: 'editor', sel: '.rail',
    ko: ['페이지 목록을 넓은 화면에서 기본 표시', '기본 꺼짐(Android prefs "rail"=false, Mac @AppStorage page-rail=false). ⋮ › 페이지 목록 표시로만 켬', '2쪽 이상 노트를 넓은 화면에서 열면 기본 표시. 사용자가 끄면 그 선택을 기기별로 기억. 머리에 숨기기, 바닥에 페이지 추가·페이지 관리'],
    en: ['Page list shown by default on wide screens', 'Off by default (Android prefs "rail"=false, Mac @AppStorage page-rail=false); only ⋮ › Show page list turns it on', 'Shown when a note with 2+ pages opens on a wide screen; once you hide it, that choice is kept per device. Hide at the top, add page and manage pages at the bottom'],
    src: 'ui/EditorScreen.kt railOpen, pageRail() · mac NoteScreen.swift railOpen, PageRail',
    wip: { ko: '작업본도 기본 꺼짐(prefs "rail"=false) 그대로', en: 'Still off by default in the work branch (prefs "rail" = false)' } },
  { n: 5, go: 'editor', sel: '.model-pill',
    ko: ['AI 패널: 위는 지금 대화, 아래는 보낼 곳', '1행 AI·모델 단추, 2행 ‘대화 · 제목 ▾’·새 대화·좌우 (Android) / 한 줄에 좌우·모델·대화·새 대화 (Mac)', '머리줄: 대화 제목(목록 열기)·새 대화·AI 도구·좌우·닫기. 모델은 입력칸 아래 보내기 옆 — 어디로 가는지 보내는 자리에서 확인'],
    en: ['AI panel: conversation on top, destination at the bottom', 'Row 1 AI and model, row 2 “Conversation · title ▾”, new, side (Android) / one row with side, model, conversations, new (Mac)', 'Header: conversation title (opens the list), new, AI tools, side, close. The model sits by Send, so you see where a question goes where you send it'],
    src: 'ui/NoteChatPanel.kt make() header/sessions · mac ChatPanel.swift head',
    wip: { ko: '작업본도 1행 모델·2행 ‘대화 · 제목’ 그대로', en: 'The work branch keeps the model on row 1 and ‘Conversation · title’ on row 2' } },
  { n: 6, go: 'editor', sel: '.sess-btn',
    ko: ['대화 목록을 패널 안에서', '대화 목록·검색이 문서를 덮는 모달 창 (ConversationUi.sessions / ConversationSheet)', '패널 안 목록: 검색, 노트를 바꿀 때 대화 유지/노트별, 행마다 이름 변경·내보내기(Markdown·TXT·JSON)·문맥과 메모·삭제. 문서와 쓰던 질문이 그대로 보임'],
    en: ['Conversation list inside the panel', 'The list and search open a modal that covers the page (ConversationUi.sessions / ConversationSheet)', 'An in-panel list with search, keep/per-note mode and per-row rename, export (Markdown · TXT · JSON), context & memos and delete; the page and your draft stay visible'],
    src: 'ui/ConversationUi.kt sessions(), records() · mac ChatPanel.swift ConversationSheet',
    wip: { ko: '작업본도 모달 창(ConversationUi.sessions) 그대로', en: 'Still a modal in the work branch (ConversationUi.sessions)' } },
  { n: 7, go: 'editor', sel: '.cchips',
    ko: ['문맥 칩의 켜짐·꺼짐을 분명하게', '꺼진 칩은 글자에 취소선 (NoteChatPanel.pageChanged, ChatPanel.chip)', '켜짐 = 채운 칩과 체크, 꺼짐 = 빈 칩. 같은 정보를 취소선 없이, 보낼 것만 진하게'],
    en: ['Context chips read clearly as on or off', 'An off chip is shown with strike-through text (NoteChatPanel.pageChanged, ChatPanel.chip)', 'On = filled chip with a check, off = empty chip; no strike-through'],
    src: 'ui/NoteChatPanel.kt pageChanged() · mac ChatPanel.swift chip()',
    wip: { ko: '작업본에 반영: 켜짐은 끝에 체크, 꺼짐은 취소선 없음, 읽기용 상태 ‘포함·제외’(BilingualUiFixture가 확인)', en: 'Done in the work branch: a check at the end when on, no strike-through when off, spoken state ‘Included/Excluded’ (asserted by BilingualUiFixture)' } },
  { n: 8, go: 'editor', sel: '.tb, .tb-float',
    ko: ['툴바: 항목과 순서는 그대로, 묶음·상태만 정리', '텍스트·펜·형광펜·지우개·선택 | AI·실행 취소·다시 실행 | 즐겨찾는 펜 | 색 | 굵기 | 도형·잠금 | 툴바 설정. 용어가 플랫폼마다 다름', '같은 항목·순서·위치(위/아래/떠 있게)·접기. 활성 배경·색 링·구분선만 Juice 톤. ‘실행 취소/다시 실행’, ‘영역 지우개’로 용어 통일'],
    en: ['Toolbar: same tools and order, cleaner grouping', 'Text, pen, highlighter, eraser, select | AI, undo, redo | favorite pens | colors | widths | shape, lock | customize; terms differ by platform', 'Same tools, order, docking (top/bottom/floating) and folding; Juice tone for active state, swatch rings and dividers; one term set (Undo/Redo, Area eraser)'],
    src: 'ui/EditorScreen.kt toolbarContent() · ui/ToolbarConfig.kt · mac EditTools.swift',
    wip: { ko: '작업본: Android ‘되돌리기·다시하기’(ui_undo·ui_redo), 배지 ‘부분 지우개’ 그대로', en: 'Work branch: Android still says 되돌리기/다시하기 (ui_undo, ui_redo); the badge still says 부분 지우개' } },
  { n: 9, go: 'library', sel: '[data-act="import"], [data-act="new-note"]',
    ko: ['서재: 가져오기 한 단추, Mac 새 노트 단추, 표지에 쪽 수', 'PDF 가져오기는 상단, 삼성 노트 가져오기는 ⋮ 안. Mac도 태블릿의 둥근 새 노트 단추', '가져오기 ▾(PDF · 삼성 노트). 태블릿은 둥근 새 노트 유지, Mac은 상단 ‘새 노트’(⌘N). 넓은 화면은 검색칸 상시. 표지 아래 ‘5쪽 · 시각’'],
    en: ['Library: one Import button, a Mac New note button, page counts', 'Import PDF on top, Samsung import inside ⋮; the Mac copies the tablet’s round new-note button', 'Import ▾ (PDF · Samsung Notes). Tablet keeps the round button; the Mac gets a toolbar New note (⌘N). Search field always shown on wide screens. Card detail “5 pages · time”'],
    src: 'ui/LibraryScreen.kt paintBar(), moreMenu() · mac LibraryScreen.swift bar, NoteGrid',
    wip: { ko: '작업본도 그대로(가져오기는 상단 PDF + ⋮ 안 삼성)', en: 'Unchanged in the work branch (PDF on top, Samsung inside ⋮)' } },
  { n: 10, go: 'editor', sel: '[data-act="back"]',
    ko: ['같은 것을 같은 이름으로', '‘보관함으로’(뒤로)와 ‘서재’, Android ‘되돌리기’와 Mac ‘실행 취소’, 배지 ‘부분 지우개’와 카드 ‘영역 지우개’', '서재 · 실행 취소/다시 실행 · 영역 지우개. ENGLISH-PREPARATION 용어집과 같은 키'],
    en: ['One name for one thing', '“보관함으로” (back) vs “서재”, Android “되돌리기” vs Mac “실행 취소”, badge “부분 지우개” vs card “영역 지우개”', 'Library · Undo/Redo · Area eraser, with the glossary keys of ENGLISH-PREPARATION'],
    src: 'ui/EditorScreen.kt header(), showToolBadge() · mac EditTools.swift',
    wip: { ko: '작업본: ‘보관함으로’(ui_back_to_library)와 배지 ‘부분 지우개’(ui_partial_eraser)가 남음, 카드는 ‘영역 지우개’', en: 'Work branch: ‘보관함으로’ (ui_back_to_library) and the badge ‘부분 지우개’ (ui_partial_eraser) remain; the card says ‘영역 지우개’' } },
  { n: 11, go: 'mac-settings', sel: '[data-change="11"]',
    ko: ['Mac 연결 안내 문구를 실제 동작에 맞춤', 'ConnectView: ‘맥은 받기만 하고 Drive에는 아무것도 쓰지 않아요’ — build 192는 편집을 게시함(NotePublisher.publishEdits)', '‘맥에서 고친 노트도 같은 Drive 앱 공간으로 올라가 태블릿과 이어져요’'],
    en: ['Mac connection copy matches what it does', 'ConnectView: “the Mac only receives and never writes to Drive” — build 192 publishes edits (NotePublisher.publishEdits)', '“Notes you change on this Mac also go to the same app space on Drive and continue on the tablet”'],
    src: 'mac/Sources/PenLens/Screens.swift ConnectView · PenLensSync/NotePublisher.swift',
    wip: { ko: '작업본에 반영(5349ee0): ‘맥에서 고친 노트도 같은 Drive 앱 저장 공간에 올라가 태블릿과 동기화돼요.’', en: 'Done in the work branch (5349ee0): the copy now says edits made on the Mac go to the same Drive app space' } }
];
function rvToast(msg) { const el = $('#rv-toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(rvToast.t); rvToast.t = setTimeout(() => el.classList.remove('show'), 4200); }
function renderReview() {
  $('#rv-title').textContent = t('rf.title');
  $('#rv-base').textContent = t('rf.base');
  $('#rv-note').textContent = t('rf.synthetic');
  $('#rv-tablet').textContent = t('rf.tablet'); $('#rv-mac').textContent = t('rf.mac');
  $('#rv-tablet').setAttribute('aria-pressed', S.platform === 'tablet'); $('#rv-mac').setAttribute('aria-pressed', S.platform === 'mac');
  $('#rv-ko').setAttribute('aria-pressed', S.lang === 'ko'); $('#rv-en').setAttribute('aria-pressed', S.lang === 'en');
  $('#rv-cmp').textContent = t('rf.changes'); $('#rv-cmp').setAttribute('aria-pressed', S.compare);
  $('#rv-reset').textContent = t('rf.reset');
  // Sibling versions as published next to this draft (/compare/app-opus/); opened from the folder, only the web draft is beside it.
  const links = $('#rv-links');
  if (links) {
    const deployed = /\/compare\/app-opus\/?/.test((window.location && window.location.pathname) || '');
    const v = [[deployed ? '../web-opus/' : '../web/index.html', 'rf.link_web', '']].concat(deployed ? [['../../versions/juice-app/', 'rf.link_juice_app', 'opt'], ['../../versions/juice-web/', 'rf.link_juice_web', 'opt'], ['../../versions/github-current/', 'rf.link_site', 'opt'], ['../../classic/', 'rf.link_classic', 'opt']] : []);
    links.innerHTML = `<b>${t('rf.links')}</b>` + v.map(([href, key, cls]) => `<a${cls ? ` class="${cls}"` : ''} href="${href}">${t(key)}</a>`).join('');
  }
  const dr = $('#drawer'); dr.hidden = !S.compare;
  $('#device').classList.toggle('cmp', S.compare);
  document.documentElement.lang = S.lang;
  document.title = t('rf.title');
  if (S.compare) {
    const L = S.lang;
    dr.innerHTML = `<h2>${t('rf.drawer_title')}</h2><p class="rv-hint">${t('rf.drawer_hint')}</p><div class="rv-list">` +
      CHANGES.map(c => { const x = c[L]; return `<button class="rv-item" data-change-go="${c.n}"><b><span>${c.n}</span>${esc(x[0])}</b><div class="row"><em>${t('rf.now')}</em><div>${esc(x[1])}</div></div>${c.wip ? `<div class="row"><em class="w">${t('rf.wip')}</em><div>${esc(c.wip[L])}</div></div>` : ''}<div class="row"><em class="d">${t('rf.draft')}</em><div>${esc(x[2])}</div></div><div class="src">${esc(c.src)}</div></button>`; }).join('') +
      `<div class="rv-item" style="cursor:default"><b>${t('rf.kept_h')}</b><div>${esc(t('rf.kept'))}</div></div>` +
      `<div class="rv-item" style="cursor:default"><b>${t('rf.states')}</b><div style="margin:4px 0 6px">${t('rf.sync_states')}</div><div style="display:flex;gap:6px;flex-wrap:wrap">` +
      ['auto', 'pending', 'running', 'wifi', 'failed', 'none'].map(k => `<button class="rv-btn" data-sync-state="${k}" aria-pressed="${S.sync === k}">${t('rf.st_' + k)}</button>`).join('') +
      `</div><div style="margin-top:8px"><button class="rv-btn" data-import-preview="1">${t('rf.import_preview')}</button></div></div></div>`;
  }
}
function fit() {
  const stage = $('#stage'), dev = $('#device'), wrap = $('#device-wrap');
  const W = S.platform === 'mac' ? 1440 : 1280, H = S.platform === 'mac' ? 900 : 800;
  const pad = S.platform === 'mac' ? 22 : 32;
  const k = Math.min(1, (stage.clientWidth - pad * 2) / W, (stage.clientHeight - pad * 2) / H);
  R.k = k;
  dev.style.transform = `scale(${k})`;
  wrap.style.width = W * k + 'px'; wrap.style.height = H * k + 'px';
}

/* ============================== overlays ============================== */
function ov() { return $('#ov'); }
function appRect() { return $('#app').getBoundingClientRect(); }
function relRect(el) { const a = appRect(), r = el.getBoundingClientRect(); return { x: (r.left - a.left) / R.k, y: (r.top - a.top) / R.k, w: r.width / R.k, h: r.height / R.k }; }
function closeOverlays() { const o = ov(); if (o) o.innerHTML = ''; }
function place(el, anchor, opts) {
  const o = ov(); const appW = o.clientWidth, appH = o.clientHeight;
  const w = el.offsetWidth, h = el.offsetHeight;
  let x, y;
  if (anchor && anchor.nodeType) { const r = relRect(anchor); x = opts && opts.alignLeft ? r.x : r.x + r.w - w; y = r.y + r.h + 6; if (y + h > appH - 8) y = Math.max(8, r.y - h - 6); }
  else if (anchor) { x = anchor.x; y = anchor.y; }
  else { x = (appW - w) / 2; y = (appH - h) / 2; }
  el.style.left = clamp(x, 8, appW - w - 8) + 'px'; el.style.top = clamp(y, 8, appH - h - 8) + 'px';
}
/* The backdrop closes on click (not pointerdown) so the dismissing press never reaches the control underneath. */
function scrim(dim, onClose) { const s = document.createElement('div'); s.className = 'scrim' + (dim ? ' dim' : ''); s.addEventListener('click', e => { if (e.target === s) { closeOverlays(); onClose && onClose(); } }); ov().appendChild(s); return s; }
function menu(anchor, groups, opts) {
  opts = opts || {}; closeOverlays(); scrim(false, opts.onClose);
  const runs = []; const el = document.createElement('div'); el.className = 'menu'; el.setAttribute('role', 'menu'); el.style.width = (opts.width || 264) + 'px';
  const item = it => {
    const i = runs.push(it) - 1;
    const right = it.checked !== undefined ? `<span class="sw" role="switch" aria-checked="${!!it.checked}"></span>` : it.chosen ? ic('check', 's20') : it.more ? `<span class="chev">${ic('chevron-right', 's18')}</span>` : '';
    return `<button class="mi${it.danger ? ' danger' : ''}${it.chosen ? ' chosen' : ''}" data-i="${i}" role="menuitem"${it.disabled ? ' disabled' : ''}>${it.icon ? ic(it.icon, 's20') : ''}<span class="lbl">${esc(it.label)}${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</span>${right}</button>`;
  };
  el.innerHTML = groups.filter(g => g && g.length).map(g => `<div class="grp">${g.map(item).join('')}</div>`).join('') +
    (opts.icons ? `<div class="icons">${opts.icons.map(it => { const i = runs.push(it) - 1; return `<button class="ib" data-i="${i}" title="${esc(it.label)}" aria-label="${esc(it.label)}">${ic(it.icon)}</button>`; }).join('')}</div>` : '');
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const it = runs[+b.dataset.i]; if (!it || it.disabled) return; if (!it.keep) closeOverlays(); it.run && it.run(b); });
  ov().appendChild(el); place(el, anchor, opts); return el;
}
function pop(anchor, html, opts) {
  opts = opts || {}; if (!opts.stack) closeOverlays(); scrim(!!opts.dim, opts.onClose);
  const el = document.createElement('div'); el.className = 'pop'; el.style.width = (opts.width || 320) + 'px'; el.innerHTML = html;
  ov().appendChild(el); place(el, anchor, opts); opts.mount && opts.mount(el); return el;
}
function dialog(o) {
  closeOverlays(); scrim(true, o.onClose);
  const el = document.createElement('div'); el.className = 'dlg'; el.setAttribute('role', 'dialog'); if (o.width) el.style.width = o.width + 'px';
  el.innerHTML = `${o.title ? `<h3>${esc(o.title)}</h3>` : ''}${o.message ? `<p>${esc(o.message)}</p>` : ''}${o.body || ''}<div class="acts">${(o.buttons || []).map((b, i) => `<button class="btn ${b.kind || 'plain'}" data-b="${i}">${esc(b.label)}</button>`).join('')}</div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (!b) return; const bt = o.buttons[+b.dataset.b]; if (!bt.keep) closeOverlays(); bt.run && bt.run(el); });
  ov().appendChild(el); o.mount && o.mount(el); return el;
}
function toast(msg) {
  const o = ov(); if (!o) return; $$('.toast', o).forEach(x => x.remove());
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg; o.appendChild(el);
  setTimeout(() => el.remove(), 2300);
}
function notice(msg, action, run) {
  const wrap = $('.canvas-wrap'); if (!wrap) { toast(msg); return; }
  $$('.notice', wrap).forEach(x => x.remove());
  const el = document.createElement('div'); el.className = 'notice'; el.innerHTML = `<span>${esc(msg)}</span><button>${esc(action)}</button>`;
  el.querySelector('button').onclick = () => { el.remove(); run(); };
  wrap.appendChild(el); setTimeout(() => el.remove(), 5000);
}
function askText(title, value, done, ph) {
  dialog({ title, body: `<input class="field" style="margin-top:10px" value="${esc(value || '')}" placeholder="${esc(ph || '')}">`,
    buttons: [{ label: t('c.cancel') }, { label: t('c.save'), kind: 'primary', run: el => { const v = el.querySelector('input').value.trim(); if (v) done(v); } }],
    mount: el => { const i = el.querySelector('input'); i.focus(); i.select(); i.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = i.value.trim(); closeOverlays(); if (v) done(v); } }); } });
}

/* ============================== notes helpers ============================== */
const note = () => S.notes.find(n => n.id === S.openId);
const pageOf = (n, slot) => n.pages.find(p => p.slot === slot);
const posOf = (n, slot) => n.pages.findIndex(p => p.slot === slot);
function curSlot() { const n = note(); if (!n) return null; if (R.visibleSlot != null && pageOf(n, R.visibleSlot)) return R.visibleSlot; const v = S.views[n.id]; return v && pageOf(n, v.slot) ? v.slot : n.pages[0].slot; }
function wide() { return true; }
function railShown() { const n = note(); const pref = S.ed.railPref[S.platform]; if (pref !== null && pref !== undefined) return pref; return wide() && n && n.pages.length >= 2; }
function isFav(id) { return S.favorites.includes(id); }
function touch(n) { n.modified = Date.now(); }
function syncLabel() {
  switch (S.sync) {
    case 'none': return { text: t('sync.connect'), dot: '#8e97a6' };
    case 'pending': return { text: t('sync.pending', { n: 2 }), dot: '#b8821e' };
    case 'running': return { text: t('sync.running', { d: 1, t: 3 }), dot: '#364d9b' };
    case 'failed': return { text: t('sync.failed'), dot: '#a32f3b' };
    case 'wifi': return { text: t('sync.wait_wifi'), dot: '#b8821e' };
    default: return { text: t('sync.auto', { date: stamp(NOW - 7 * MIN) }), dot: '#2e7d5b' };
  }
}

/* ============================== main render ============================== */
function render() {
  const dev = $('#device');
  dev.className = 'device ' + S.platform + (S.compare ? ' cmp' : '');
  dev.dataset.theme = theme();
  const top = $('#chrome-top'), bottom = $('#chrome-bottom');
  if (S.platform === 'tablet') {
    top.className = 'sysbar'; top.innerHTML = `<span>9:41</span><span class="sys-r">${ic('wifi', 's16')}<svg width="24" height="12" viewBox="0 0 24 12" aria-hidden="true"><rect x=".5" y=".5" width="20" height="11" rx="3" fill="none" stroke="currentColor"/><rect x="2" y="2" width="14" height="8" rx="1.5" fill="currentColor"/><rect x="21.5" y="4" width="2" height="4" rx="1" fill="currentColor"/></svg></span>`;
    bottom.className = 'navbar'; bottom.innerHTML = '<i></i>'; bottom.hidden = false;
  } else {
    top.className = 'mac-title' + (R.macFull ? ' gone' : ''); top.innerHTML = `<span class="lights"><i></i><i></i><i></i></span>${esc(S.screen === 'editor' && note() ? 'PenLens — ' + note().title : 'PenLens')}`;
    bottom.hidden = true;
  }
  const app = $('#app');
  app.innerHTML = '';
  if (S.screen === 'settings' && S.platform === 'tablet') renderSettings(app);
  else if (S.screen === 'editor' && note()) renderEditor(app);
  else { S.screen = 'library'; renderLibrary(app); }
  if (S.platform === 'mac' && S.macSettings) renderMacSettings(app);
  const o = document.createElement('div'); o.className = 'ov'; o.id = 'ov'; app.appendChild(o);
  renderReview();
  fit();
}
function theme() { const m = S.set.screen; return m === 'dark' ? 'dark' : 'light'; }

/* ============================== library ============================== */
const RESERVED = ['all', 'folders', 'recent', 'favorites', 'trash'];
function libNotes() {
  const L = S.lib; let list = S.notes.filter(n => L.shelf === 'trash' ? n.trashed : !n.trashed);
  if (L.shelf === 'favorites') list = list.filter(n => isFav(n.id));
  else if (!RESERVED.includes(L.shelf)) list = list.filter(n => n.folder === L.shelf);
  if (L.shelf === 'recent') list = list.filter(n => Date.now() - n.modified < 14 * DAY);
  const q = L.query.trim().toLowerCase();
  if (q) list = list.filter(n => (n.title + ' ' + n.folder + ' ' + (n.kind === 'pdf' ? 'PDF' : t('library.all'))).toLowerCase().includes(q));
  const coll = new Intl.Collator(loc());
  const by = { recent: (a, b) => b.modified - a.modified, oldest: (a, b) => a.modified - b.modified, title: (a, b) => coll.compare(a.title, b.title), title_desc: (a, b) => coll.compare(b.title, a.title), pages: (a, b) => b.pages.length - a.pages.length }[L.sort];
  list.sort(by);
  return list;
}
function sections(list) {
  const L = S.lib; const byDate = L.sort === 'recent' || L.sort === 'oldest';
  const today = new Date(); today.setHours(0, 0, 0, 0); const t0 = today.getTime();
  const label = n => {
    if (L.favTop && isFav(n.id) && S.lib.shelf !== 'trash') return t('library.sec_pinned');
    if (!(byDate && L.grouped)) return null;
    if (n.modified >= t0) return t('library.sec_today');
    if (n.modified >= t0 - 6 * DAY) return t('library.sec_week');
    if (n.modified >= t0 - 29 * DAY) return t('library.sec_month');
    const d = new Date(n.modified); return d.toLocaleDateString(loc(), d.getFullYear() === today.getFullYear() ? { month: 'long' } : { year: 'numeric', month: 'long' });
  };
  if (L.favTop && S.lib.shelf !== 'trash') list = list.filter(n => isFav(n.id)).concat(list.filter(n => !isFav(n.id)));
  const out = []; let cur = null;
  list.forEach(n => { const l = label(n); if (!cur || cur.title !== l) { cur = { title: l, notes: [] }; out.push(cur); } cur.notes.push(n); });
  return out;
}
function folderCounts() { const c = {}; S.notes.filter(n => !n.trashed && n.folder).forEach(n => { const parts = n.folder.split('/'); for (let i = 1; i <= parts.length; i++) { const k = parts.slice(0, i).join('/'); c[k] = (c[k] || 0) + 1; } }); return c; }
function renderLibrary(app) {
  const L = S.lib, mac = S.platform === 'mac', trash = L.shelf === 'trash';
  const counts = folderCounts();
  const entry = (key, icon, label, count, extra) => `<button class="re${L.shelf === key ? ' on' : ''}" data-act="shelf" data-k="${esc(key)}" ${extra || ''}>${icon}<span>${esc(label)}</span>${count != null ? `<span class="cnt">${count}</span>` : ''}</button>`;
  const live = S.notes.filter(n => !n.trashed);
  const sync = syncLabel();
  const rail = `<nav class="lib-rail" aria-label="${esc(t('library.all'))}">
    <div class="brand" data-change="1"><img src="icon.svg" alt=""><b>PenLens</b><button class="ib" data-act="settings" title="${esc(t('library.settings'))}" aria-label="${esc(t('library.settings'))}">${ic('settings')}</button></div>
    <div class="rail-scroll">
      ${entry('all', ic('library'), t('library.all'), live.length)}
      ${entry('folders', ic('folder'), t('library.folders'), null)}
      ${entry('recent', ic('history'), t('library.recent'), null)}
      ${entry('favorites', ic('star'), t('library.favorites'), live.filter(n => isFav(n.id)).length)}
      ${entry('trash', ic('trash'), t('library.trash'), S.notes.filter(n => n.trashed).length)}
      <div class="rail-sep"></div>
      <div class="rail-h"><span>${t('library.folder_heading')}</span><button class="ib" style="--hit:38px" data-act="add-folder" title="${esc(t('library.add_folder'))}" aria-label="${esc(t('library.add_folder'))}">${ic('folder-plus', 's20')}</button></div>
      ${S.folders.length ? S.folders.map(f => { const depth = f.split('/').length - 1; return entry(f, `<span class="fdot" style="background:${['#a3abb8', '#5b8def', '#f5c451', '#5db884'][S.folders.indexOf(f) % 4]};margin-left:${depth * 16}px"></span>`, f.split('/').pop(), counts[f] || 0); }).join('') : `<p class="muted" style="font-size:12px;margin:2px 12px 6px">${t('library.no_folders')}</p>`}
      ${mac ? '' : `<div class="rail-sep"></div>
      <button class="re" data-act="not-drawn">${ic('window')}<span>${t('library.artifacts')}</span></button>
      <button class="re" data-act="global-chats">${ic('history')}<span>${t('library.chats')}</span></button>
      <button class="re" data-act="not-drawn">${ic('book-open')}<span>${t('library.video')}</span></button>`}
    </div>
    <button class="sync-btn" data-act="sync" title="${esc(sync.text)}">${ic('refresh', 's18')}<span>${esc(sync.text)}</span><i class="dot" style="background:${sync.dot}"></i></button>
  </nav>`;
  const list = libNotes();
  const title = L.shelf === 'all' ? t('library.all') : RESERVED.includes(L.shelf) ? t('library.' + L.shelf) : L.shelf.split('/').pop();
  const parent = !RESERVED.includes(L.shelf) && L.shelf.includes('/') ? L.shelf.split('/').slice(0, -1).join(' › ') : '';
  let sub = L.query.trim() ? t('library.count_results', { n: list.length }) : trash ? (list.length ? t('library.count_notes', { n: list.length }) : t('library.trash_empty')) : t('library.count_notes', { n: list.length });
  if (parent) sub = t('library.in_folder', { parent, rest: sub });
  let body = '';
  if (L.shelf === 'folders' && !L.query.trim()) {
    const tops = S.folders.filter(f => !f.includes('/'));
    body = `<div class="grid small">${tops.map(f => `<button class="card" data-act="shelf" data-k="${esc(f)}"><div class="cover" style="display:flex;align-items:center;justify-content:center;background:var(--neutral);color:var(--accent)">${ic('folder', 's26')}</div><div class="t">${esc(f)}</div><div class="d">${t('library.count_notes', { n: counts[f] || 0 })}</div></button>`).join('')}</div>`;
  } else if (!list.length) {
    body = `<div class="empty">${esc(L.query.trim() ? t('library.empty_search') : L.shelf === 'favorites' ? t('library.empty_fav') : trash ? t('library.trash_empty') : !RESERVED.includes(L.shelf) ? t('library.empty_folder') : t(mac ? 'library.empty_all_mac' : 'library.empty_all_tablet'))}</div>`;
  } else {
    body = sections(list).map(sec => `${sec.title ? `<div class="sec-h">${esc(sec.title)}</div>` : ''}${L.view === 'list' || L.view === 'simple' ? `<div class="rows">${sec.notes.map(n => noteRow(n)).join('')}</div>` : `<div class="grid${L.view === 'small' ? ' small' : ''}">${sec.notes.map(n => noteCard(n)).join('')}</div>`}`).join('');
  }
  const selecting = !!R.libSel;
  const chosen = R.libSel || new Set();
  const barCnt = selecting ? `<label style="display:flex;align-items:center;gap:6px;font-size:14px;color:var(--muted)"><input type="checkbox" data-act="sel-all" ${chosen.size && chosen.size === list.length ? 'checked' : ''}>${t('library.sel_all')}</label><b style="font-size:19px;margin-left:10px">${chosen.size ? t('library.sel_count', { n: chosen.size }) : t('library.sel_none')}</b><span style="flex:1"></span><button class="btn plain" data-act="sel-done">${t('c.done')}</button>` : '';
  const importBtn = trash ? (S.notes.some(n => n.trashed) ? `<button class="btn plain" data-act="empty-trash">${t('library.empty_trash')}</button>` : '') :
    mac ? `<button class="btn outline" data-act="import-pdf" data-change="9">${ic('file-input', 's18')}${t('library.import_pdf_btn')}</button>` :
      `<button class="btn outline" data-act="import" data-change="9">${ic('file-input', 's18')}${t('library.import')}${ic('chevron-down', 's16')}</button>`;
  const bar = selecting ? `<div class="lib-bar">${barCnt}</div>` : `<div class="lib-bar">
      ${L.railShown ? '' : `<button class="ib" data-act="show-rail" title="${esc(t('library.show_sidebar'))}">${ic('panel-left')}</button>`}
      <span class="small-title" id="small-title">${esc(title)}</span>
      <label class="lib-search">${ic('search', 's18')}<input id="lib-q" value="${esc(L.query)}" placeholder="${esc(t('library.search_ph'))}" aria-label="${esc(t('library.search'))}"></label>
      ${importBtn}
      ${trash ? '' : `<button class="ib" data-act="sort-menu" title="${esc(t('library.sort'))}" aria-label="${esc(t('library.sort'))}">${ic('sort')}</button>`}
      <button class="ib" data-act="view-menu" title="${esc(t('library.view'))}" aria-label="${esc(t('library.view'))}">${ic('grid')}</button>
      <button class="ib" data-act="lib-more" title="${esc(t('library.more'))}" aria-label="${esc(t('library.more'))}">${ic('more')}</button>
      ${mac && !trash ? `<button class="btn primary" data-act="new-note" data-change="9" title="${esc(t('library.new_note'))} (⌘N)">${ic('plus', 's18')}${t('library.new_note')}</button>` : ''}
    </div>`;
  const selbar = !selecting ? '' : trash ? `<div class="selbar"><button data-act="sel-restore" ${chosen.size ? '' : 'disabled'}>${ic('restore')}${t('library.sel_restore')}</button><button class="danger" data-act="sel-purge" ${chosen.size ? '' : 'disabled'}>${ic('trash')}${t('library.sel_purge')}</button></div>` :
    (() => { const picked = [...chosen]; const allFav = picked.length && picked.every(isFav); return `<div class="selbar"><button data-act="sel-move" ${picked.length ? '' : 'disabled'}>${ic('folder-input')}${t('library.sel_move')}</button><button data-act="native" ${picked.length === 1 ? '' : 'disabled'}>${ic('share')}${t('library.sel_share')}</button><button data-act="sel-fav" ${picked.length ? '' : 'disabled'}>${ic('star')}${t(allFav ? 'library.sel_unfav' : 'library.sel_fav')}</button><button data-act="sel-trash" ${picked.length ? '' : 'disabled'}>${ic('trash')}${t('library.sel_delete')}</button><button data-act="sel-more" ${picked.length === 1 ? '' : 'disabled'}>${ic('more')}${t('library.sel_more')}</button></div>`; })();
  app.insertAdjacentHTML('beforeend', `<div class="lib">${L.railShown ? rail : ''}<main class="lib-main">${bar}<div class="lib-scroll" id="lib-scroll"><div class="lib-title"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${body}</div>${!mac && !trash && !selecting ? `<button class="fab" data-act="new-note" title="${esc(t('library.new_note'))}" aria-label="${esc(t('library.new_note'))}">${ic('pen', 's26')}</button>` : ''}${selbar}</main></div>`);
  const sc = $('#lib-scroll'); if (R.libScroll) sc.scrollTop = R.libScroll;
  sc.addEventListener('scroll', () => { R.libScroll = sc.scrollTop; const st = $('#small-title'); if (st) st.classList.toggle('show', sc.scrollTop > 60); }, { passive: true });
  const q = $('#lib-q'); if (q) q.addEventListener('input', () => { S.lib.query = q.value; const pos = q.selectionStart; render(); const q2 = $('#lib-q'); if (q2) { q2.focus(); q2.setSelectionRange(pos, pos); } });
}
function noteDetail(n) { return n.trashed ? timeLabel(n.trashed) : `${t('library.pages', { n: n.pages.length })} · ${timeLabel(n.modified)}`; }
function coverHTML(n) {
  const pg = n.pages[0]; const portrait = pg.h > pg.w;
  return `<div class="cover${portrait ? ' portrait' : ''}">${thumbSVG(n, pg)}${n.kind === 'pdf' ? '<span class="badge-pdf">PDF</span>' : ''}${n.driveOnly ? `<div class="away"><span>${ic('cloud', 's16')}${t('library.drive_only')}</span></div>` : ''}</div>`;
}
function noteCard(n) {
  const sel = R.libSel && R.libSel.has(n.id);
  return `<div class="card${sel ? ' sel' : ''}" data-note="${n.id}" role="button" tabindex="0" aria-label="${esc(n.title)}">${coverHTML(n)}${R.libSel ? `<span class="ck">${sel ? ic('check', 's16') : ''}</span>` : ''}${isFav(n.id) && !R.libSel ? `<span class="star">${ic('star', 's16')}</span>` : ''}<div class="t">${esc(n.title)}</div><div class="d">${esc(noteDetail(n))}</div></div>`;
}
function noteRow(n) {
  const sel = R.libSel && R.libSel.has(n.id);
  return `<div class="row-note${S.lib.view === 'simple' ? ' simple' : ''}${sel ? ' sel' : ''}" data-note="${n.id}" role="button" tabindex="0">${R.libSel ? `<span class="ck" style="position:static;display:inline-flex;width:24px;height:24px;border-radius:7px;border:1.5px solid var(--border-strong);align-items:center;justify-content:center;${sel ? 'background:var(--accent);border-color:var(--accent);color:#fff' : ''}">${sel ? ic('check', 's16') : ''}</span>` : ''}${coverHTML(n)}<div><div class="t2">${esc(n.title)}</div><div class="d2">${esc((n.folder ? n.folder + ' · ' : '') + noteDetail(n))}</div></div></div>`;
}
function openNote(id) {
  const n = S.notes.find(x => x.id === id); if (!n) return;
  if (n.trashed) { startLibSel(id); return; }
  if (n.driveOnly) { dialog({ title: t('library.drive_only_title'), message: t('library.drive_only_msg'), buttons: [{ label: t('c.cancel') }, { label: t('library.download'), kind: 'primary', run: () => rvToast(t('rf.drive_only')) }] }); return; }
  S.openId = id; S.screen = 'editor'; R.visibleSlot = null; R.sel = null; R.range = null; R.searching = false; R.hits = [];
  const v = S.views[id]; S.ed.zoom = v ? v.zoom || 1 : 1;
  if (S.ed.tool === 'text') S.ed.tool = S.ed.before || 'pen';
  // 노트별 대화: the panel follows the note to its own last conversation.
  if (S.chat.perNote) { if (!S.chat.cur[id]) { const s = newSession(id, true); S.chat.cur[id] = s.id; } }
  R.listOpen = false; save(); render();
}
function startLibSel(id) { R.libSel = new Set(id ? [id] : []); render(); }

/* ============================== editor: layout ============================== */
function renderEditor(app) {
  const n = note(), ed = S.ed, mac = S.platform === 'mac';
  const cls = ['ed', ed.read ? 'read' : ed.tool];
  const showTb = !ed.read;
  // Tablet full screen (EditorScreen fullScreen) drops only the header; the page list and AI panel stay as they are.
  const full = ed.full && !mac;
  const fsExit = full && (ed.read || ed.tool === 'text' || !ed.items.includes('fullscreen'));
  const head = full ? '' : R.searching ? searchBarHTML() : headerHTML(n);
  const tb = showTb && ed.dock !== 'float' ? `<div class="tb ${ed.dock}" data-change="8" role="toolbar">${toolbarHTML()}</div>` : '';
  const aiOn = ed.aiOpen;
  const rail = railShown() ? railHTML(n) : '';
  const ai = aiOn ? `<div class="ai-edge" data-edge title="${esc(t('chat.resize'))}"><i></i></div><section class="ai" style="width:${aiWidth()}px" aria-label="AI">${aiHTML()}</section>` : '';
  const aiLeft = ed.aiSide === 'left';
  const canvas = `<div class="canvas-wrap" id="canvas-wrap"><div class="canvas" id="canvas"><div class="pages${ed.layout === 'horizontal' ? ' single' : ''}" id="pages"></div></div>
     ${showTb && ed.dock === 'float' ? floatBarHTML() : ''}
     ${fsExit ? `<button class="ib fs-exit" data-act="full-off" title="${esc(t('editor.fullscreen_exit'))}">${ic('minimize')}</button>` : ''}
     ${ed.tool === 'select' && !ed.read ? rangeTrayHTML() : ''}
     ${S.dict ? dictHTML() : ''}
  </div>`;
  const body = aiLeft && aiOn ? `<section class="ai" style="width:${aiWidth()}px" aria-label="AI">${aiHTML()}</section><div class="ai-edge" data-edge data-left="1"><i></i></div>${rail}${canvas}` : `${rail}${canvas}${ai}`;
  app.insertAdjacentHTML('beforeend', `<div class="${cls.join(' ')}" id="ed">${head}${ed.dock === 'top' ? tb : ''}<div class="ed-body${aiLeft ? ' ai-left' : ''}">${body}</div>${ed.dock === 'bottom' ? tb : ''}</div>`);
  buildPages();
  bindCanvas();
  bindEdge();
  if (aiOn) afterAI();
  requestAnimationFrame(() => { restoreView(); updateVisible(); });
}
function aiWidth() {
  const total = S.platform === 'mac' ? 1440 : 1280; const rail = railShown() ? (S.platform === 'mac' ? 140 : 128) : 0;
  const room = total - rail - 9; return clamp(S.ed.aiWidth[S.platform], 300, Math.max(301, Math.round(room * 0.62)));
}
function headerHTML(n) {
  const mac = S.platform === 'mac', slot = curSlot(), pos = posOf(n, slot) + 1, total = n.pages.length;
  const marked = n.bookmarks.includes(slot);
  const rec = S.rec ? recCapsuleHTML() : '';
  return `<header class="hdr">
    <button class="ib" data-act="back" title="${esc(t('editor.back'))}" aria-label="${esc(t('editor.back'))}" data-change="10">${ic('arrow-left')}</button>
    <button class="title" data-act="rename" title="${esc(t('editor.rename_hint'))}">${esc(n.title)}</button>
    <span class="grow"></span>
    <button class="pill" id="page-badge" data-act="jump" aria-label="${esc(t('editor.page_badge', { n: pos, t: total }))}"${mac ? ' data-change="3"' : ''}>${pos} / ${total}</button>
    <button class="ib${marked ? ' on' : ''}" id="bm-btn" data-act="bookmark" title="${esc(t(marked ? 'editor.unbookmark' : 'editor.bookmark'))}${mac ? ' (⌘D)' : ''}" aria-pressed="${marked}">${ic(marked ? 'bookmark-on' : 'bookmark')}</button>
    ${rec}
    ${!mac && !S.rec ? `<button class="ib" data-act="record" title="${esc(t('editor.record'))}" aria-label="${esc(t('editor.record'))}">${ic('mic')}</button>` : ''}
    <button class="ib" data-act="read" aria-pressed="${S.ed.read}" title="${esc(t(S.ed.read ? 'editor.read_off' : 'editor.read'))}">${ic('book-open')}</button>
    <button class="ib" data-act="ai-toggle" aria-pressed="${S.ed.aiOpen}" title="${esc(t(mac ? 'editor.ai_mac' : 'editor.ai'))}" data-change="3">${ic('sparkles')}</button>
    <button class="ib" data-act="insert" title="${esc(t('editor.insert'))}" aria-label="${esc(t('editor.insert'))}">${ic('plus')}</button>
    <button class="ib" data-act="more" title="${esc(t('editor.more'))}" aria-label="${esc(t('editor.more'))}">${ic('more')}</button>
  </header>`;
}
function recCapsuleHTML() {
  const el = Date.now() - S.rec.start; const place = R.placeBusy ? t('rec.finding') : t('rec.place');
  return `<div class="rec-cap" role="group" aria-label="${esc(t('rec.time'))}">
    <button class="rec-clock" data-act="rec-place"><span class="dot"></span><span id="rec-clock">${clockText(el)}</span><span class="rec-place">${ic('locate', 's16')}${esc(place)}</span></button>
    <button class="btn outline" data-act="rec-memo">${ic('sticky', 's18')}${t('rec.memo')}</button>
    <button class="btn ${S.dict ? 'soft' : 'outline'}" data-act="dict-toggle">${ic('captions', 's18')}${t('rec.dictation')}</button>
    <button class="btn soft" data-act="rec-missed">${ic('sparkles', 's18')}${t('rec.missed')}</button>
    <button class="rec-stop" data-act="rec-stop" title="${esc(t('rec.stop'))}" aria-label="${esc(t('rec.stop'))}">${ic('stop', 's18')}</button>
  </div>`;
}
function searchBarHTML() {
  const cnt = R.query.trim() ? (R.hits.length ? `${R.hit + 1}/${R.hits.length}` : t('search.none')) : '';
  return `<header class="search-bar"><button class="ib" data-act="search-close" title="${esc(t('library.close_search'))}">${ic('arrow-left')}</button>
    <label class="sf">${ic('search', 's18')}<input id="note-q" value="${esc(R.query)}" placeholder="${esc(t('search.ph'))}"><button class="ib" style="--hit:34px" data-act="search-clear" title="${esc(t('search.clear'))}">${ic('x', 's18')}</button></label>
    <span class="cnt">${esc(cnt)}</span>
    <button class="ib" data-act="search-prev" title="${esc(t('search.prev'))}"${R.hits.length ? '' : ' disabled'}>${ic('chevron-up')}</button>
    <button class="ib" data-act="search-next" title="${esc(t('search.next'))}"${R.hits.length ? '' : ' disabled'}>${ic('chevron-down')}</button></header>`;
}

/* ---- toolbar ---- */
function toolBtn(tool, icon, label, desc) {
  const on = S.ed.tool === tool || (tool === 'eraser' && S.ed.tool === 'eraser');
  return `<button class="ib${on ? ' on' : ''}" data-act="tool" data-tool="${tool}" title="${esc(desc || label)}" aria-label="${esc(label)}" aria-pressed="${on}">${ic(icon)}</button>`;
}
function toolbarHTML() {
  const ed = S.ed, mac = S.platform === 'mac';
  if (ed.tool === 'text') return textBarHTML();
  const rule = '<span class="rule-v"></span>';
  let h = toolBtn('text', 'keyboard', t('tool.text')) + toolBtn('pen', 'pen', t('tool.pen'), t('tool.pen_d')) + toolBtn('highlighter', 'highlighter', t('tool.highlighter'), t('tool.highlighter_d')) +
    toolBtn('eraser', 'eraser', t('tool.eraser'), t('tool.eraser_d')) + toolBtn('lasso', 'lasso', mac ? t('tool.lasso_mac') : t('tool.lasso'), t('tool.lasso_d'));
  if (mac) {
    h += toolBtn('hand', 'hand', t('tool.hand'), t('tool.hand_d')) + rule +
      `<button class="ib" data-act="undo" title="${esc(t('tool.undo'))} (⌘Z)" ${canUndo() ? '' : 'disabled'}>${ic('undo')}</button><button class="ib" data-act="redo" title="${esc(t('tool.redo'))} (⇧⌘Z)" ${canRedo() ? '' : 'disabled'}>${ic('redo')}</button>` + rule;
    if (ed.tool === 'pen' || ed.tool === 'highlighter') h += colorsHTML(5) + rule + sizesHTML(3) + rule;
    if (ed.tool === 'lasso' && R.sel) h += `<button class="ib" data-act="sel-cut" title="${esc(t('tool.cut'))} (⌘X)">${ic('scissors')}</button><button class="ib" data-act="sel-copy" title="${esc(t('tool.copy'))} (⌘C)">${ic('copy')}</button><button class="ib" data-act="sel-delete" title="${esc(t('tool.delete'))} (⌫)">${ic('trash')}</button>` + rule;
    h += `<button class="ib" data-act="paste" title="${esc(t('tool.paste'))} (⌘V)">${ic('paste')}</button><button class="ib" data-act="pick-image" title="${esc(t('tool.image'))}">${ic('image-plus')}</button>`;
    return h;
  }
  let afterRule = false;
  const r = () => { if (!afterRule) { h += rule; afterRule = true; } };
  ed.items.forEach(item => {
    if (item === 'ai') { h += `<button class="ib${ed.aiOpen ? ' on' : ''}" data-act="ai-toggle" data-long="ai-menu" title="${esc(t('tool.ai_d'))}" aria-label="${esc(t('tool.ai'))}">${ic('sparkles')}</button>`; afterRule = false; }
    else if (item === 'fullscreen') { h += `<button class="ib${ed.full ? ' on' : ''}" data-act="full-toggle" title="${esc(t(ed.full ? 'editor.fullscreen_exit' : 'tool.fullscreen'))}" aria-pressed="${ed.full}">${ic(ed.full ? 'minimize' : 'maximize')}</button>`; afterRule = false; }
    else if (item === 'undo') { h += `<button class="ib" data-act="undo" title="${esc(t('tool.undo'))}" ${canUndo() ? '' : 'disabled'}>${ic('undo')}</button>`; afterRule = false; }
    else if (item === 'redo') { h += `<button class="ib" data-act="redo" title="${esc(t('tool.redo'))}" ${canRedo() ? '' : 'disabled'}>${ic('redo')}</button>`; afterRule = false; }
    else if (item === 'favorites') { r(); h += `<button class="ib" data-act="pin-pen" title="${esc(t('tool.add_pen'))}">${ic('pen-star')}</button>` + ed.pens.map((p, i) => { const on = (p.hl ? ed.tool === 'highlighter' && ed.hlColor === p.c : ed.tool === 'pen' && ed.color === p.c && ed.brush === p.b); return `<button class="fav${on ? ' on' : ''}" data-act="fav-pen" data-i="${i}" title="${esc(t(p.hl ? 'tool.highlighter' : 'pen.' + p.b))}">${ic(p.hl ? 'highlighter' : 'pen', 's20')}<i style="background:${p.c}"></i></button>`; }).join(''); afterRule = false; r(); }
    else if (item === 'color') { r(); h += colorsHTML(5); afterRule = false; r(); }
    else if (item === 'size') { r(); h += sizesHTML(3); afterRule = false; r(); }
    else if (item === 'shape') { h += `<button class="ib${ed.shape ? ' on' : ''}" data-act="toggle" data-k="shape" title="${esc(t('tool.shape'))}" aria-pressed="${ed.shape}">${ic('shapes')}</button>`; afterRule = false; }
    else if (item === 'lock') { h += `<button class="ib${ed.lock ? ' on' : ''}" data-act="toggle" data-k="lock" title="${esc(t('tool.lock'))}" aria-pressed="${ed.lock}">${ic('lock')}</button>`; afterRule = false; }
    else if (item === 'finger') { h += `<button class="ib${ed.finger ? ' on' : ''}" data-act="toggle" data-k="finger" title="${esc(t('tool.finger'))}" aria-pressed="${ed.finger}">${ic('hand')}</button>`; afterRule = false; }
  });
  r();
  h += `<button class="ib" data-act="toolbar-edit" title="${esc(t('tool.edit'))}" aria-label="${esc(t('tool.edit'))}">${ic('toolbar-edit')}</button>`;
  if (ed.dock === 'float') h += `<button class="ib" data-act="tb-collapse" title="${esc(t('toolbar.collapse'))}">${ic('minimize')}</button>`;
  return h;
}
function colorsHTML(n) { const ed = S.ed; const cur = ed.tool === 'highlighter' ? ed.hlColor : ed.color; return ed.quickColors.slice(0, n).map(c => `<button class="swatch${cur === c ? ' on' : ''}" data-act="color" data-c="${c}" title="${esc(t('tool.color'))}"><i style="background:${c}"></i></button>`).join(''); }
const HL_SIZES = [2, 3, 5];
function sizesHTML(n) { const ed = S.ed; const names = ['tool.fine', 'tool.medium', 'tool.bold']; return ed.quickSizes.slice(0, n).map((s, i) => `<button class="sizedot${(ed.tool === 'highlighter' ? ed.hlSize === HL_SIZES[i] : ed.size === s) ? ' on' : ''}" data-act="size" data-s="${s}" title="${esc(t(names[i]))}"><i style="width:${4 + i * 4}px;height:${4 + i * 4}px"></i></button>`).join(''); }
function textBarHTML() {
  const ed = S.ed; const rule = '<span class="rule-v"></span>';
  return `<button class="ib" data-act="text-exit" title="${esc(t('text.handwriting'))}">${ic('handwriting')}</button><button class="btn plain" data-act="text-add">${ic('textbox', 's20')}${t('text.add_box')}</button>${rule}
    <button class="ib" data-act="text-size" data-d="-2" title="${esc(t('text.size'))}">${ic('minus')}</button><b style="width:34px;text-align:center;font-size:15px">${ed.textSize}</b><button class="ib" data-act="text-size" data-d="2" title="${esc(t('text.size'))}">${ic('plus')}</button>${rule}
    <button class="ib${ed.textBold ? ' on' : ''}" data-act="text-bold" title="${esc(t('text.bold'))}">${ic('bold')}</button>${rule}
    ${['#202431', '#1447ff', '#ff3636', '#2e7d5b'].map(c => `<button class="swatch${ed.textColor === c ? ' on' : ''}" data-act="text-color" data-c="${c}"><i style="background:${c}"></i></button>`).join('')}${rule}
    ${['left', 'center', 'right'].map(a => `<button class="ib${ed.textAlign === a ? ' on' : ''}" data-act="text-align" data-a="${a}" title="${esc(t('text.align_' + a))}">${ic('align-' + a)}</button>`).join('')}`;
}
function floatBarHTML() {
  if (S.ed.collapsed) { const icon = { text: 'keyboard', pen: 'pen', highlighter: 'highlighter', eraser: 'eraser', lasso: 'lasso', select: 'scan-text', hand: 'hand' }[S.ed.tool] || 'pen'; return `<button class="tb-folded" data-act="tb-expand" title="${esc(t('toolbar.expand'))}" data-change="8">${ic(icon)}</button>`; }
  return `<div class="tb-float" data-change="8" style="left:${S.ed.floatX * 100}%"><span class="grip" data-grip title="${esc(t('editor.toolbar_tip'))}">${ic('grip', 's18')}</span><div class="tb" role="toolbar">${toolbarHTML()}</div></div>`;
}
function rangeTrayHTML() {
  const has = !!R.range;
  return `<div class="range-tray" role="toolbar">${ic('scan-text', 's20')}${has ? `<button class="btn primary" data-act="range-explain">${ic('sparkles', 's18')}${t('range.explain')}</button><button class="btn outline" data-act="range-ask">${ic('message', 's18')}${t('range.ask')}</button><button class="btn outline" data-act="range-ocr">${ic('scan-line', 's18')}${t('range.ocr')}</button><button class="btn outline" data-act="range-ink">${ic('type', 's18')}${t('range.ink')}</button>` : `<span class="muted" style="padding:0 10px 0 2px">${t('range.hint')}</span>`}<button class="ib" data-act="range-close" title="${esc(t('range.close'))}">${ic('x')}</button></div>`;
}
function dictHTML() {
  const sp = S.set.speech; const langLbl = sp === 'mixed' ? t('dict.mixed_short') : sp === 'en' ? 'English' : '한국어';
  return `<div class="dict" role="region" aria-live="polite"><div class="dict-top"><span class="dot"></span><b style="font-size:13.5px">${t('dict.listening')}</b><button class="btn plain" style="height:34px;color:var(--muted)" data-act="dict-lang">${ic('languages', 's18')}${esc(langLbl)}</button><span style="flex:1"></span><button class="btn soft" style="height:36px" data-act="dict-put" disabled>${ic('textbox', 's18')}${t('dict.put')}</button><button class="ib" data-act="dict-toggle" title="${esc(t('dict.off'))}">${ic('x')}</button></div><div class="dict-body">${t('dict.empty')}</div></div>`;
}

/* ---- page rail ---- */
function railHTML(n) {
  const slot = curSlot(); const mac = S.platform === 'mac';
  return `<aside class="rail" data-change="4" aria-label="${esc(t('rail.title'))}"><div class="rail-head"><span>${t('rail.title')} · ${n.pages.length}</span><button class="ib" data-act="rail-hide" title="${esc(t('rail.hide'))}" aria-label="${esc(t('rail.hide'))}">${ic('chevron-left', 's18')}</button></div>
    <div class="rail-list" id="rail-list">${n.pages.map((pg, i) => thumbHTML(n, pg, i, slot)).join('')}</div>
    <div class="rail-foot"><button class="ib" data-act="rail-add" title="${esc(t('rail.add'))}">${ic('file-plus', 's20')}</button>${mac ? '' : `<button class="ib" data-act="pm-open" title="${esc(t('rail.manage'))}">${ic('grid', 's20')}</button>`}</div></aside>`;
}
function thumbHTML(n, pg, i, slot) {
  return `<div class="thumb${pg.slot === slot ? ' cur' : ''}" data-thumb="${pg.slot}" title="${esc(t('rail.drag_hint'))}" style="width:${S.platform === 'mac' ? 112 : 102}px"><div class="tp">${thumbSVG(n, pg)}</div>${n.bookmarks.includes(pg.slot) ? `<span class="bm">${ic('bookmark-on', 's16')}</span>` : ''}<button class="tm" data-act="page-menu" data-slot="${pg.slot}" title="${esc(t('page.menu', { n: i + 1 }))}">${ic('more', 's16')}</button><div class="tn">${i + 1}</div></div>`;
}
function refreshRail() {
  const n = note(), list = $('#rail-list'); if (!n || !list) return;
  const st = list.scrollTop; const slot = curSlot();
  list.innerHTML = n.pages.map((pg, i) => thumbHTML(n, pg, i, slot)).join('');
  list.scrollTop = st;
  const head = $('.rail-head span'); if (head) head.textContent = `${t('rail.title')} · ${n.pages.length}`;
}
function refreshThumb(slot) {
  const n = note(); const el = $(`[data-thumb="${slot}"] .tp`); const pg = pageOf(n, slot); if (el && pg) el.innerHTML = thumbSVG(n, pg);
}

/* ---- pages ---- */
function baseWidth() { const c = $('#canvas'); const w = c ? c.clientWidth : 800; return Math.max(240, Math.min(w - 48, 1180)); }
function pageScale(pg) {
  if (S.ed.layout === 'horizontal') { const c = $('#canvas'); const h = c ? c.clientHeight - 40 : 600; return Math.min(baseWidth() / pg.w, h / pg.h) * S.ed.zoom; }
  return baseWidth() / pg.w * S.ed.zoom;
}
function buildPages() {
  const n = note(), box = $('#pages'); if (!box) return;
  box.innerHTML = n.pages.map(pg => {
    const k = pageScale(pg); const W = Math.round(pg.w * k), H = Math.round(pg.h * k);
    const dark = n.kind === 'note' && theme() === 'dark' && S.set.noteDark ? ' note-dark' : '';
    return `<div class="page${dark}" data-slot="${pg.slot}" style="width:${W}px;height:${H}px"><svg class="ps" viewBox="0 0 ${pg.w} ${pg.h}" preserveAspectRatio="none"><g class="bgc">${pageBG(n, pg)}</g><g class="hits"></g><g class="ink">${inkSVG(pg)}</g><g class="live"></g></svg><div class="pl" style="width:${pg.w}px;height:${pg.h}px;transform:scale(${W / pg.w})">${layerHTML(pg)}</div></div>`;
  }).join('');
  if (S.ed.layout === 'horizontal') { box.style.flexDirection = 'row'; box.style.alignItems = 'center'; box.style.padding = '20px 24px'; box.style.width = 'max-content'; }
  if (R.searching) paintHits();
}
function layoutPages() {
  const n = note();
  $$('#pages .page').forEach(el => { const pg = pageOf(n, +el.dataset.slot); if (!pg) return; const k = pageScale(pg); const W = Math.round(pg.w * k), H = Math.round(pg.h * k); el.style.width = W + 'px'; el.style.height = H + 'px'; const pl = el.querySelector('.pl'); pl.style.transform = `scale(${W / pg.w})`; });
  placeSelBar();
}
function layerHTML(pg) {
  const tbs = (pg.tb || []).map(b => `<div class="tbx${b.memo ? ' memo' : ''}${R.editingTb === b.id ? ' editing' : ''}" data-tb="${b.id}" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;font-size:${b.size}px;color:${b.color};font-weight:${b.bold ? 700 : 400};text-align:${b.align || 'left'}"${R.editingTb === b.id ? ' contenteditable="true"' : ''}>${b.stamp ? `<span class="stamp" contenteditable="false">${esc(b.stamp)}</span>` : ''}${esc(b.text)}</div>`).join('');
  const imgs = (pg.img || []).map(im => `<div class="pimg" data-img="${im.id}" style="left:${im.x}px;top:${im.y}px;width:${im.w}px;height:${im.h}px"><img src="${im.src}" alt=""></div>`).join('');
  let sel = '';
  if (R.sel && R.sel.slot === pg.slot) { const b = R.sel.box; sel = `<div class="selbox" style="left:${b.x - 6}px;top:${b.y - 6}px;width:${b.w + 12}px;height:${b.h + 12}px"><i class="h tl"></i><i class="h tr"></i><i class="h bl"></i><i class="h br" data-h="br"></i></div>`; }
  let rg = '';
  if (R.range && R.range.slot === pg.slot) { const b = R.range; rg = `<div class="range-rect" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px"></div>`; }
  return tbs + imgs + sel + rg;
}
function pageEl(slot) { return $(`#pages .page[data-slot="${slot}"]`); }
function refreshPage(slot, opts) {
  const n = note(), el = pageEl(slot), pg = pageOf(n, slot); if (!el || !pg) return;
  el.querySelector('g.ink').innerHTML = inkSVG(pg);
  if (!opts || !opts.inkOnly) el.querySelector('.pl').innerHTML = layerHTML(pg);
  if (!opts || !opts.noThumb) refreshThumb(slot);
}
function refreshLayer(slot) { const n = note(), el = pageEl(slot), pg = pageOf(n, slot); if (el && pg) el.querySelector('.pl').innerHTML = layerHTML(pg); }

/* ---- view state: visible page, restore, zoom anchor ---- */
function updateVisible() {
  const c = $('#canvas'); if (!c || !note()) return;
  const cr = c.getBoundingClientRect(); const mid = cr.top + cr.height * 0.4;
  let best = null, bd = Infinity;
  $$('#pages .page').forEach(el => { const r = el.getBoundingClientRect(); const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)); if (d < bd) { bd = d; best = el; } });
  if (!best) return;
  const slot = +best.dataset.slot;
  if (slot !== R.visibleSlot) {
    R.visibleSlot = slot;
    const n = note(); const pos = posOf(n, slot) + 1;
    const badge = $('#page-badge'); if (badge) { badge.textContent = `${pos} / ${n.pages.length}`; badge.setAttribute('aria-label', t('editor.page_badge', { n: pos, t: n.pages.length })); }
    const bm = $('#bm-btn'); if (bm) { const on = n.bookmarks.includes(slot); bm.classList.toggle('on', on); bm.innerHTML = ic(on ? 'bookmark-on' : 'bookmark'); bm.title = t(on ? 'editor.unbookmark' : 'editor.bookmark'); }
    $$('.thumb').forEach(th => th.classList.toggle('cur', +th.dataset.thumb === slot));
    const th = $(`.thumb[data-thumb="${slot}"]`); const list = $('#rail-list');
    if (th && list) { const tr = th.getBoundingClientRect(), lr = list.getBoundingClientRect(); if (tr.top < lr.top || tr.bottom > lr.bottom) list.scrollTop += (tr.top - lr.top) / R.k - 30; }
    refreshChips();
  }
  saveView();
}
function saveView() {
  const n = note(), c = $('#canvas'); if (!n || !c) return;
  const slot = R.visibleSlot != null ? R.visibleSlot : curSlot(); const el = pageEl(slot); if (!el) return;
  const er = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
  S.views[n.id] = { slot, zoom: S.ed.zoom, ry: ((cr.top - er.top) / er.height) };
  save();
}
function restoreView() {
  const n = note(), c = $('#canvas'); if (!n || !c) return;
  const v = S.views[n.id]; if (!v || !pageOf(n, v.slot)) return;
  const el = pageEl(v.slot); if (!el) return;
  const er = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
  c.scrollTop += ((er.top - cr.top) + (v.ry || 0) * er.height) / R.k;
}
function goToSlot(slot) {
  const c = $('#canvas'), el = pageEl(slot); if (!c || !el) return;
  const er = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
  if (S.ed.layout === 'horizontal') c.scrollLeft += (er.left - cr.left) / R.k - 24; else c.scrollTop += (er.top - cr.top) / R.k - 18;
  R.visibleSlot = null; updateVisible();
}
function anchorAt(cx, cy) {
  const els = $$('#pages .page'); let best = null, bd = Infinity;
  els.forEach(el => { const r = el.getBoundingClientRect(); const d = cy >= r.top && cy <= r.bottom ? 0 : Math.min(Math.abs(cy - r.top), Math.abs(cy - r.bottom)); if (d < bd) { bd = d; best = el; } });
  if (!best) return null;
  const r = best.getBoundingClientRect();
  return { slot: +best.dataset.slot, rx: (cx - r.left) / r.width, ry: (cy - r.top) / r.height, cx, cy };
}
// Zoom keeps the point under the fingers on the same spot of the same page (PRODUCT-DESIGN §4): the
// anchor is a page slot and a position inside that page, never a document-wide Y multiplied by the ratio,
// so the fixed gaps between pages do not push later pages away.
function setZoom(z, cx, cy) {
  if (S.ed.lock) { flashZoom(); return; }
  const c = $('#canvas'); if (!c) return;
  z = clamp(Math.round(z * 100) / 100, 0.5, 4);
  if (cx == null) { const cr = c.getBoundingClientRect(); cx = cr.left + cr.width / 2; cy = cr.top + cr.height / 2; }
  const a = anchorAt(cx, cy);
  S.ed.zoom = z; layoutPages();
  if (a) { const el = pageEl(a.slot); const r = el.getBoundingClientRect(); c.scrollLeft += (r.left + a.rx * r.width - a.cx) / R.k; c.scrollTop += (r.top + a.ry * r.height - a.cy) / R.k; }
  flashZoom(); saveView();
}
function flashZoom() {
  const wrap = $('#canvas-wrap'); if (!wrap) return;
  let chip = $('.zoom-chip', wrap);
  if (!chip) { chip = document.createElement('button'); chip.className = 'chip-float zoom-chip'; chip.dataset.act = 'zoom-menu'; wrap.appendChild(chip); }
  const pct = Math.round(S.ed.zoom * 100);
  chip.textContent = S.ed.lock ? t('zoom.locked', { p: pct }) : pct + '%';
  clearTimeout(R.zoomFlash);
  if (Math.abs(S.ed.zoom - 1) < 0.005 && !S.ed.lock) R.zoomFlash = setTimeout(() => chip.remove(), 2600);
}

/* ---- undo / redo: one gesture, one step; snapshots of the note's pages ---- */
function snapshot() { const n = note(); (R.undo[n.id] = R.undo[n.id] || []).push(clone(n.pages)); if (R.undo[n.id].length > 80) R.undo[n.id].shift(); R.redo[n.id] = []; }
const canUndo = () => { const n = note(); return !!(n && R.undo[n.id] && R.undo[n.id].length); };
const canRedo = () => { const n = note(); return !!(n && R.redo[n.id] && R.redo[n.id].length); };
function undo() { const n = note(); if (!canUndo()) { toast(t('toast.undo_none')); return; } R.redo[n.id].push(clone(n.pages)); n.pages = R.undo[n.id].pop(); afterHistory(); }
function redo() { const n = note(); if (!canRedo()) return; R.undo[n.id].push(clone(n.pages)); n.pages = R.redo[n.id].pop(); afterHistory(); }
function afterHistory() { R.sel = null; touch(note()); const c = $('#canvas'); const st = c ? c.scrollTop : 0; buildPages(); if (c) c.scrollTop = st; refreshRail(); refreshToolbar(); save(); }
function refreshToolbar() {
  const tb = $('#ed .tb'); if (tb) tb.innerHTML = toolbarHTML();
  const wrap = $('#canvas-wrap'); if (wrap && S.ed.dock === 'float') { const old = $('.tb-float, .tb-folded', wrap); if (old) old.outerHTML = floatBarHTML(); }
  const ed = $('#ed'); if (ed) ed.className = 'ed ' + (S.ed.read ? 'read' : S.ed.tool);
}

/* ============================== editor: input ============================== */
function toLogical(pageElm, cx, cy) { const n = note(); const pg = pageOf(n, +pageElm.dataset.slot); const r = pageElm.getBoundingClientRect(); return [(cx - r.left) / r.width * pg.w, (cy - r.top) / r.height * pg.h]; }
const touches = new Map();
function bindCanvas() {
  const c = $('#canvas'); if (!c) return;
  c.style.touchAction = 'none';
  c.addEventListener('scroll', () => { if (!R.raf) R.raf = requestAnimationFrame(() => { R.raf = 0; updateVisible(); placeSelBar(); }); }, { passive: true });
  c.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(S.ed.zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY); } }, { passive: false });
  c.addEventListener('pointerdown', onDown);
  c.addEventListener('pointermove', onMove);
  c.addEventListener('pointerup', onUp);
  c.addEventListener('pointercancel', onUp);
  c.addEventListener('dblclick', e => { const tb = e.target.closest('.tbx'); if (tb) editTextBox(tb.dataset.tb); });
}
function drawingTool() { return !S.ed.read && ['pen', 'highlighter', 'eraser', 'lasso', 'select', 'text'].includes(S.ed.tool); }
function onDown(e) {
  if (e.button > 0 && e.pointerType === 'mouse') return;
  const c = $('#canvas');
  const isTouch = e.pointerType === 'touch';
  if (isTouch) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { if (R.drag && R.drag.kind === 'draw') cancelStroke(); startPinch(); c.setPointerCapture(e.pointerId); return; }
    if (!(S.ed.finger && drawingTool())) { R.drag = { kind: 'pan', x: e.clientX, y: e.clientY, id: e.pointerId }; c.setPointerCapture(e.pointerId); return; }
  }
  if (e.target.closest('.selbox .h')) { startResize(e); c.setPointerCapture(e.pointerId); return; }
  if (R.editingTb && e.target.closest('.tbx.editing')) return;
  const pageElm = e.target.closest('.page');
  if (!pageElm) { if (!isTouch && (S.ed.read || S.ed.tool === 'hand')) { R.drag = { kind: 'pan', x: e.clientX, y: e.clientY, id: e.pointerId }; c.setPointerCapture(e.pointerId); } return; }
  if (R.editingTb) commitTextBox();
  if (S.ed.read || S.ed.tool === 'hand') { R.drag = { kind: 'pan', x: e.clientX, y: e.clientY, id: e.pointerId }; c.setPointerCapture(e.pointerId); return; }
  const slot = +pageElm.dataset.slot; const [x, y] = toLogical(pageElm, e.clientX, e.clientY);
  const tool = S.ed.tool;
  c.setPointerCapture(e.pointerId);
  if (tool === 'text') { const tb = e.target.closest('.tbx'); if (tb) { editTextBox(tb.dataset.tb); return; } addTextBox(slot, x, y); return; }
  if (tool === 'lasso') {
    if (R.sel && R.sel.slot === slot && inside(R.sel.box, x, y)) { snapshot(); R.drag = { kind: 'move', slot, x, y, lastX: x, lastY: y, pageElm }; return; }
    R.sel = null; hideSelBar(); refreshLayer(slot);
    R.drag = { kind: 'lasso', slot, pts: [[x, y]], pageElm };
    const live = pageElm.querySelector('g.live'); live.innerHTML = '<path class="lasso-live" fill="rgba(54,77,155,.06)" stroke="#364d9b" stroke-width="2" stroke-dasharray="7 6" vector-effect="non-scaling-stroke"/>';
    return;
  }
  if (tool === 'select') { R.range = null; refreshLayer(slot); R.drag = { kind: 'range', slot, x0: x, y0: y, pageElm }; return; }
  if (tool === 'eraser') { snapshot(); R.drag = { kind: 'erase', slot, pageElm, any: false, last: [x, y] }; eraseAt(slot, x, y, x, y); return; }
  // pen / highlighter
  const hl = tool === 'highlighter', ed = S.ed;
  const pr = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
  const s = hl ? mkStroke('hl', ed.hlColor, ed.hlSize * 4.6, [[x, y, pr]], 'ballpoint', false) : mkStroke('pen', ed.color, ed.size * 4.6, [[x, y, pr]], ed.brush, ed.pressure);
  snapshot();
  const live = pageElm.querySelector('g.live'); live.innerHTML = strokeSVG(s);
  R.drag = { kind: 'draw', slot, stroke: s, pageElm, still: Date.now(), sx: x, sy: y };
  armShapeHold();
}
function onMove(e) {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (R.pinch && touches.size >= 2) { movePinch(); return; }
  }
  const d = R.drag; if (!d) return;
  const c = $('#canvas');
  if (d.kind === 'pan') { if (d.id !== e.pointerId) return; c.scrollLeft -= (e.clientX - d.x) / R.k; c.scrollTop -= (e.clientY - d.y) / R.k; d.x = e.clientX; d.y = e.clientY; return; }
  if (d.kind === 'resize') { moveResize(e); return; }
  if (!d.pageElm) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  if (d.kind === 'draw') {
    evs.forEach(ev => { const [x, y] = toLogical(d.pageElm, ev.clientX, ev.clientY); const last = d.stroke.p[d.stroke.p.length - 1]; if (Math.hypot(x - last[0], y - last[1]) < 0.8) return; d.stroke.p.push([x, y, ev.pointerType === 'pen' ? (ev.pressure || 0.5) : 0.5]); if (Math.hypot(x - d.sx, y - d.sy) > 3) { d.sx = x; d.sy = y; d.still = Date.now(); armShapeHold(); } });
    d.pageElm.querySelector('g.live').innerHTML = strokeSVG(d.stroke);
  } else if (d.kind === 'erase') {
    evs.forEach(ev => { const [x, y] = toLogical(d.pageElm, ev.clientX, ev.clientY); eraseAt(d.slot, d.last[0], d.last[1], x, y); d.last = [x, y]; });
  } else if (d.kind === 'lasso') {
    const [x, y] = toLogical(d.pageElm, e.clientX, e.clientY);
    if (S.ed.lassoRect) d.pts = [d.pts[0], [x, d.pts[0][1]], [x, y], [d.pts[0][0], y]]; else d.pts.push([x, y]);
    d.pageElm.querySelector('.lasso-live').setAttribute('d', 'M' + d.pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L') + 'Z');
  } else if (d.kind === 'move') {
    const [x, y] = toLogical(d.pageElm, e.clientX, e.clientY); moveSelection(x - d.lastX, y - d.lastY); d.lastX = x; d.lastY = y;
  } else if (d.kind === 'range') {
    const [x, y] = toLogical(d.pageElm, e.clientX, e.clientY);
    R.range = { slot: d.slot, x: Math.min(d.x0, x), y: Math.min(d.y0, y), w: Math.abs(x - d.x0), h: Math.abs(y - d.y0) };
    refreshLayer(d.slot);
  }
}
function onUp(e) {
  if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (R.pinch && touches.size < 2) { R.pinch = null; saveView(); } }
  const d = R.drag; if (!d) return;
  if (d.id != null && d.id !== e.pointerId && d.kind === 'pan') return;
  R.drag = null; clearTimeout(R.shapeT);
  const n = note();
  if (d.kind === 'draw') {
    const pg = pageOf(n, d.slot); const s = d.stroke;
    d.pageElm.querySelector('g.live').innerHTML = '';
    if (s.p.length === 1) s.p.push([s.p[0][0] + 0.5, s.p[0][1] + 0.5, s.p[0][2]]);
    pg.ink.push(s); touch(n); refreshPage(d.slot, { inkOnly: true }); refreshToolbar(); save();
  } else if (d.kind === 'erase') {
    if (!d.any) { R.undo[n.id].pop(); } else { touch(n); refreshThumb(d.slot); refreshToolbar(); save(); }
  } else if (d.kind === 'lasso') {
    d.pageElm.querySelector('g.live').innerHTML = '';
    if (d.pts.length > 2) selectIn(d.slot, d.pts);
  } else if (d.kind === 'move' || d.kind === 'resize') {
    touch(n); refreshThumb(d.slot); refreshToolbar(); save();
  } else if (d.kind === 'range') {
    if (!R.range || R.range.w < 12 || R.range.h < 12) R.range = null;
    refreshLayer(d.slot); const tray = $('.range-tray'); if (tray) tray.outerHTML = rangeTrayHTML();
  }
}
function cancelStroke() { const d = R.drag; if (d && d.pageElm) d.pageElm.querySelector('g.live').innerHTML = ''; const n = note(); if (n && R.undo[n.id]) R.undo[n.id].pop(); R.drag = null; }
function startPinch() {
  const ps = [...touches.values()]; const c = $('#canvas');
  R.pinch = { d0: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1, z0: S.ed.zoom, mx: (ps[0].x + ps[1].x) / 2, my: (ps[0].y + ps[1].y) / 2 };
  R.drag = null; c.style.cursor = 'grabbing';
}
function movePinch() {
  const ps = [...touches.values()].slice(0, 2); const c = $('#canvas'); const p = R.pinch;
  const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y); const mx = (ps[0].x + ps[1].x) / 2, my = (ps[0].y + ps[1].y) / 2;
  c.scrollLeft -= (mx - p.mx) / R.k; c.scrollTop -= (my - p.my) / R.k; p.mx = mx; p.my = my;
  if (!S.ed.lock) setZoom(p.z0 * d / p.d0, mx, my);
}
// 도형 자동 보정: hold the pen still at the end of a stroke and it snaps to a line or an ellipse.
function armShapeHold() {
  clearTimeout(R.shapeT); if (!S.ed.shape || S.ed.tool !== 'pen') return;
  R.shapeT = setTimeout(() => { const d = R.drag; if (!d || d.kind !== 'draw') return; const snapped = snapShape(d.stroke.p); if (snapped) { d.stroke.p = snapped; d.stroke.pv = false; d.pageElm.querySelector('g.live').innerHTML = strokeSVG(d.stroke); toast(t('toast.shape')); } }, 600);
}
function snapShape(p) {
  if (p.length < 8) return null;
  const a = p[0], b = p[p.length - 1]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let path = 0; for (let i = 1; i < p.length; i++) path += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  if (len > 30 && path / len < 1.06) return linePts(a[0], a[1], b[0], b[1], 20, 0).map(q => [q[0], q[1], 0.5]);
  if (len < path * 0.18 && path > 80) {
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return ellipsePts((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, -Math.PI / 2, 1, 0).map(q => [q[0], q[1], 0.5]);
  }
  return null;
}
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; const l = dx * dx + dy * dy; let f = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; f = clamp(f, 0, 1); return Math.hypot(px - (ax + f * dx), py - (ay + f * dy)); }
function eraseAt(slot, x0, y0, x1, y1) {
  const n = note(), pg = pageOf(n, slot); const r = 6 + S.ed.eraserSize * 40; let changed = false;
  const hit = (q) => segDist(q[0], q[1], x0, y0, x1, y1) < r;
  const next = [];
  pg.ink.forEach(s => {
    if (S.ed.hlOnly && s.k !== 'hl') { next.push(s); return; }
    if (!S.ed.eraserArea) { if (s.p.some(q => hit(q))) { changed = true; return; } next.push(s); return; }
    let run = []; let cut = false;
    s.p.forEach(q => { if (hit(q)) { cut = true; if (run.length > 1) next.push(Object.assign({}, s, { id: uid('s'), p: run })); run = []; } else run.push(q); });
    if (cut) { changed = true; if (run.length > 1) next.push(Object.assign({}, s, { id: uid('s'), p: run })); } else next.push(s);
  });
  if (changed) { pg.ink = next; R.drag && (R.drag.any = true); refreshPage(slot, { inkOnly: true, noThumb: true }); }
}

/* ---- lasso selection ---- */
function pip(pts, x, y) { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside; } return inside; }
function inside(b, x, y) { return x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8; }
function tbHeight(slot, id) { const el = $(`#pages .page[data-slot="${slot}"] .tbx[data-tb="${id}"]`); return el ? el.offsetHeight : 40; }
function selectIn(slot, poly) {
  const n = note(), pg = pageOf(n, slot);
  const ink = pg.ink.filter(s => S.ed.partial ? s.p.some(q => pip(poly, q[0], q[1])) : s.p.every(q => pip(poly, q[0], q[1]))).map(s => s.id);
  const tb = (pg.tb || []).filter(b => pip(poly, b.x + b.w / 2, b.y + tbHeight(slot, b.id) / 2)).map(b => b.id);
  const img = (pg.img || []).filter(im => pip(poly, im.x + im.w / 2, im.y + im.h / 2)).map(im => im.id);
  if (!ink.length && !tb.length && !img.length) { R.sel = null; hideSelBar(); refreshToolbar(); return; }
  R.sel = { slot, ink, tb, img, box: null }; computeBox(); refreshLayer(slot); showSelBar(); refreshToolbar();
}
function computeBox() {
  const n = note(), pg = pageOf(n, R.sel.slot); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  pg.ink.filter(s => R.sel.ink.includes(s.id)).forEach(s => s.p.forEach(q => add(q[0] - s.w / 2, q[1] - s.w / 2, q[0] + s.w / 2, q[1] + s.w / 2)));
  (pg.tb || []).filter(b => R.sel.tb.includes(b.id)).forEach(b => add(b.x, b.y, b.x + b.w, b.y + tbHeight(R.sel.slot, b.id)));
  (pg.img || []).filter(im => R.sel.img.includes(im.id)).forEach(im => add(im.x, im.y, im.x + im.w, im.y + im.h));
  R.sel.box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function moveSelection(dx, dy) {
  const n = note(), pg = pageOf(n, R.sel.slot);
  pg.ink.filter(s => R.sel.ink.includes(s.id)).forEach(s => s.p.forEach(q => { q[0] += dx; q[1] += dy; }));
  (pg.tb || []).filter(b => R.sel.tb.includes(b.id)).forEach(b => { b.x += dx; b.y += dy; });
  (pg.img || []).filter(im => R.sel.img.includes(im.id)).forEach(im => { im.x += dx; im.y += dy; });
  R.sel.box.x += dx; R.sel.box.y += dy; refreshPage(R.sel.slot, { noThumb: true }); placeSelBar();
}
function startResize(e) {
  const pageElm = e.target.closest('.page'); const [x, y] = toLogical(pageElm, e.clientX, e.clientY);
  snapshot(); const n = note(), pg = pageOf(n, R.sel.slot);
  R.drag = { kind: 'resize', slot: R.sel.slot, pageElm, x0: x, y0: y, box: Object.assign({}, R.sel.box), orig: clone({ ink: pg.ink.filter(s => R.sel.ink.includes(s.id)), tb: (pg.tb || []).filter(b => R.sel.tb.includes(b.id)), img: (pg.img || []).filter(im => R.sel.img.includes(im.id)) }) };
}
function moveResize(e) {
  const d = R.drag; const [x, y] = toLogical(d.pageElm, e.clientX, e.clientY); const b = d.box;
  let fx = clamp((b.w + x - d.x0) / Math.max(1, b.w), 0.2, 6), fy = clamp((b.h + y - d.y0) / Math.max(1, b.h), 0.2, 6);
  if (S.ed.keepRatio) fx = fy = Math.max(fx, fy);
  const n = note(), pg = pageOf(n, d.slot);
  d.orig.ink.forEach(o => { const s = pg.ink.find(z => z.id === o.id); if (!s) return; s.p = o.p.map(q => [b.x + (q[0] - b.x) * fx, b.y + (q[1] - b.y) * fy, q[2]]); s.w = o.w * Math.sqrt(fx * fy); });
  d.orig.tb.forEach(o => { const s = pg.tb.find(z => z.id === o.id); if (!s) return; s.x = b.x + (o.x - b.x) * fx; s.y = b.y + (o.y - b.y) * fy; s.w = o.w * fx; s.size = Math.round(o.size * Math.sqrt(fx * fy)); });
  d.orig.img.forEach(o => { const s = pg.img.find(z => z.id === o.id); if (!s) return; s.x = b.x + (o.x - b.x) * fx; s.y = b.y + (o.y - b.y) * fy; s.w = o.w * fx; s.h = o.h * fy; });
  R.sel.box = { x: b.x, y: b.y, w: b.w * fx, h: b.h * fy };
  refreshPage(d.slot, { noThumb: true }); placeSelBar();
}
function showSelBar() {
  hideSelBar(); if (!R.sel || S.platform === 'mac') return; // the Mac shows cut/copy/delete in its toolbar (EditToolbar)
  const wrap = $('#canvas-wrap'); if (!wrap) return;
  const el = document.createElement('div'); el.className = 'sel-bar'; el.id = 'sel-bar';
  const ink = R.sel.ink.length > 0;
  el.innerHTML = `<button data-act="sel-cut">${t('tool.cut')}</button><button data-act="sel-copy">${t('tool.copy')}</button><button data-act="paste">${t('tool.paste')}</button><button data-act="sel-delete">${t('tool.delete')}</button>`
    + (ink ? `<button data-act="sel-style">${t('select.restyle')}</button><button data-act="native">${t('select.to_text')}</button><button data-act="sel-find">${t('select.find')}</button>` : '')
    + `<button class="more" data-act="sel-more-menu" title="${esc(t('select.more'))}" aria-label="${esc(t('select.more'))}">${ic('more', 's20')}</button>`;
  wrap.appendChild(el); placeSelBar();
}
function hideSelBar() { const b = $('#sel-bar'); if (b) b.remove(); }
function placeSelBar() {
  const bar = $('#sel-bar'), wrap = $('#canvas-wrap'); if (!bar || !wrap || !R.sel) return;
  const box = $(`#pages .page[data-slot="${R.sel.slot}"] .selbox`); if (!box) { bar.style.display = 'none'; return; }
  bar.style.display = '';
  const wr = wrap.getBoundingClientRect(), br = box.getBoundingClientRect();
  const x = (br.left + br.width / 2 - wr.left) / R.k - bar.offsetWidth / 2; let y = (br.top - wr.top) / R.k - bar.offsetHeight - 10;
  if (y < 8) y = (br.bottom - wr.top) / R.k + 10;
  bar.style.left = clamp(x, 8, wrap.clientWidth - bar.offsetWidth - 8) + 'px'; bar.style.top = clamp(y, 8, wrap.clientHeight - bar.offsetHeight - 8) + 'px';
}
function reorderSel(front) { if (!R.sel) return; const n = note(), pg = pageOf(n, R.sel.slot); snapshot(); const picked = pg.ink.filter(s => R.sel.ink.includes(s.id)), rest = pg.ink.filter(s => !R.sel.ink.includes(s.id)); pg.ink = front ? rest.concat(picked) : picked.concat(rest); touch(n); refreshPage(R.sel.slot); refreshToolbar(); save(); }
function selectAllPage() { const slot = curSlot(); const pg = pageOf(note(), slot); if (S.ed.tool !== 'lasso') { S.ed.before = S.ed.tool; S.ed.tool = 'lasso'; refreshToolbar(); } R.sel = { slot, ink: pg.ink.map(s => s.id), tb: (pg.tb || []).map(x => x.id), img: (pg.img || []).map(x => x.id), box: null }; if (!R.sel.ink.length && !R.sel.tb.length && !R.sel.img.length) { R.sel = null; hideSelBar(); return; } computeBox(); refreshLayer(slot); showSelBar(); refreshToolbar(); }
function copySel(cut) {
  if (!R.sel) return; const n = note(), pg = pageOf(n, R.sel.slot);
  R.clip = clone({ ink: pg.ink.filter(s => R.sel.ink.includes(s.id)), tb: (pg.tb || []).filter(b => R.sel.tb.includes(b.id)), img: (pg.img || []).filter(im => R.sel.img.includes(im.id)), box: R.sel.box, slot: R.sel.slot });
  if (cut) deleteSel(); else toast(t('c.copied'));
}
function deleteSel() {
  if (!R.sel) return; snapshot(); const n = note(), pg = pageOf(n, R.sel.slot);
  pg.ink = pg.ink.filter(s => !R.sel.ink.includes(s.id)); pg.tb = (pg.tb || []).filter(b => !R.sel.tb.includes(b.id)); pg.img = (pg.img || []).filter(im => !R.sel.img.includes(im.id));
  const slot = R.sel.slot; R.sel = null; hideSelBar(); touch(n); refreshPage(slot); refreshToolbar(); save();
}
function paste() {
  if (!R.clip) return; const n = note(); const slot = curSlot(); const pg = pageOf(n, slot); snapshot();
  const dx = slot === R.clip.slot ? 28 : 0, dy = slot === R.clip.slot ? 28 : 0;
  const ink = clone(R.clip.ink).map(s => (s.id = uid('s'), s.p.forEach(q => { q[0] += dx; q[1] += dy; }), s));
  const tb = clone(R.clip.tb).map(b => (b.id = uid('tb'), b.x += dx, b.y += dy, b));
  const img = clone(R.clip.img).map(im => (im.id = uid('im'), im.x += dx, im.y += dy, im));
  pg.ink.push(...ink); pg.tb = (pg.tb || []).concat(tb); pg.img = (pg.img || []).concat(img);
  if (S.ed.tool !== 'lasso') { S.ed.before = S.ed.tool; S.ed.tool = 'lasso'; }
  R.sel = { slot, ink: ink.map(s => s.id), tb: tb.map(b => b.id), img: img.map(i => i.id), box: null }; computeBox();
  touch(n); refreshPage(slot); refreshToolbar(); showSelBar(); save();
}

/* ---- text boxes ---- */
function addTextBox(slot, x, y) {
  const n = note(), pg = pageOf(n, slot); snapshot();
  const b = { id: uid('tb'), x: Math.min(x, pg.w - 260), y: Math.min(y - 14, pg.h - 60), w: 320, text: '', size: S.ed.textSize, color: S.ed.textColor, bold: S.ed.textBold, align: S.ed.textAlign };
  pg.tb = pg.tb || []; pg.tb.push(b); refreshLayer(slot); editTextBox(b.id);
}
function findTb(id) { const n = note(); for (const pg of n.pages) { const b = (pg.tb || []).find(z => z.id === id); if (b) return { pg, b }; } return null; }
function editTextBox(id) {
  const f = findTb(id); if (!f) return;
  if (R.editingTb && R.editingTb !== id) commitTextBox();
  R.editingTb = id; refreshLayer(f.pg.slot);
  const el = $(`.tbx[data-tb="${id}"]`); if (!el) return;
  el.focus(); const range = document.createRange(); range.selectNodeContents(el); range.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(range);
  el.addEventListener('blur', () => setTimeout(() => { const live = $(`.tbx[data-tb="${id}"]`); if (R.editingTb === id && document.activeElement !== live) commitTextBox(); }, 80), { once: true });
}
// Read the typed text from the live element: innerText of a detached clone loses the line breaks that
// contenteditable inserts as <div>/<br>. The recording stamp is a separate non-editable span.
function boxText(el) {
  const st = el.querySelector('.stamp'); let s = el.innerText;
  const head = st ? st.innerText : '';
  if (head && s.startsWith(head)) s = s.slice(head.length);
  return s.replace(/^\n/, '').replace(/\n$/, '');
}
function commitTextBox() {
  const id = R.editingTb; if (!id) return; const f = findTb(id); if (!f) { R.editingTb = null; return; }
  const el = $(`.tbx[data-tb="${id}"]`);
  if (el) f.b.text = boxText(el);
  R.editingTb = null;
  if (!f.b.text.trim() && !f.b.stamp) f.pg.tb = f.pg.tb.filter(z => z.id !== id);
  touch(note()); refreshLayer(f.pg.slot); refreshThumb(f.pg.slot); refreshToolbar(); save();
}
function styleEditing(fn) { if (!R.editingTb) return; const f = findTb(R.editingTb); if (!f) return; const el = $(`.tbx[data-tb="${R.editingTb}"]`); if (el) f.b.text = boxText(el); fn(f.b); const id = R.editingTb; R.editingTb = null; refreshLayer(f.pg.slot); editTextBox(id); }
// Page-unit box of an SVG text node. Uses screen rectangles so text inside transformed groups
// (axis labels in the figures) lands in the right place; getBBox() ignores parent transforms.
function textBox(pageElm, pg, tx) {
  const pr = pageElm.getBoundingClientRect(), r = tx.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  return { x: (r.left - pr.left) / pr.width * pg.w, y: (r.top - pr.top) / pr.height * pg.h, w: r.width / pr.width * pg.w, h: r.height / pr.height * pg.h };
}

/* ---- search in the note ---- */
function runSearch() {
  const n = note(); R.hits = []; R.hit = 0; const q = R.query.trim().toLowerCase();
  if (q) n.pages.forEach(pg => {
    const el = pageEl(pg.slot); if (!el) return;
    $$('text', el.querySelector('g.bgc')).forEach(tx => { const s = tx.textContent; const low = s.toLowerCase(); let i = low.indexOf(q); const bb = i >= 0 ? textBox(el, pg, tx) : null; while (i >= 0 && bb) { R.hits.push({ slot: pg.slot, x: bb.x + bb.w * i / s.length, y: bb.y, w: Math.max(8, bb.w * q.length / s.length), h: bb.h }); i = low.indexOf(q, i + q.length); } });
    (pg.tb || []).forEach(b => { if (b.text.toLowerCase().includes(q)) R.hits.push({ slot: pg.slot, x: b.x, y: b.y, w: b.w, h: tbHeight(pg.slot, b.id) }); });
  });
  paintHits(); const head = $('.search-bar'); if (head) { head.outerHTML = searchBarHTML(); bindSearch(); }
  if (R.hits.length) goToHit();
}
function paintHits() { $$('#pages .page').forEach(el => { const slot = +el.dataset.slot; el.querySelector('g.hits').innerHTML = R.hits.map((h, i) => h.slot === slot ? `<rect class="hit-box${i === R.hit ? ' cur' : ''}" x="${h.x - 2}" y="${h.y - 1}" width="${h.w + 4}" height="${h.h + 2}" rx="3"/>` : '').join(''); }); }
function goToHit() {
  const h = R.hits[R.hit]; if (!h) return; const c = $('#canvas'), el = pageEl(h.slot); const pg = pageOf(note(), h.slot);
  const er = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
  c.scrollTop += (er.top + (h.y / pg.h) * er.height - cr.top - cr.height * 0.35) / R.k; paintHits();
  const cnt = $('.search-bar .cnt'); if (cnt) cnt.textContent = `${R.hit + 1}/${R.hits.length}`;
}
function bindSearch() { const i = $('#note-q'); if (!i) return; i.focus(); i.setSelectionRange(i.value.length, i.value.length); i.addEventListener('input', () => { R.query = i.value; clearTimeout(R.searchT); R.searchT = setTimeout(runSearch, 280); }); i.addEventListener('keydown', e => { if (e.key === 'Enter') { stepHit(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') closeSearch(); }); }
function stepHit(d) { if (!R.hits.length) return; R.hit = (R.hit + d + R.hits.length) % R.hits.length; goToHit(); }
function openSearch() { R.searching = true; R.query = ''; R.hits = []; const hdr = $('#ed .hdr'); if (hdr) { hdr.outerHTML = searchBarHTML(); bindSearch(); } else render(); }
function closeSearch() { R.searching = false; R.query = ''; R.hits = []; paintHits(); const sb = $('#ed .search-bar'); if (sb) sb.outerHTML = headerHTML(note()); applyCompareMarks(); }

/* ---- page operations (slot = stable id, position = order; PRODUCT-DESIGN §5) ---- */
function newSlot(n) { return Math.max(...n.pages.map(p => p.slot)) + 1; }
function insertPage(pos, srcPage) {
  const n = note(); snapshot();
  const like = srcPage || n.pages[clamp(pos - 1, 0, n.pages.length - 1)];
  const pg = { slot: newSlot(n), src: { tpl: n.kind === 'note' ? (n.template || 'lines') : 'plain' }, w: like.w, h: like.h, ink: [], tb: [], img: [] };
  n.pages.splice(pos, 0, pg); afterPages(pg.slot); toast(t('page.added', { n: pos + 1 }));
}
function duplicatePage(slot) {
  const n = note(); snapshot(); const i = posOf(n, slot); const copy = clone(n.pages[i]);
  copy.slot = newSlot(n); copy.ink.forEach(s => { s.id = uid('s'); }); (copy.tb || []).forEach(b => { b.id = uid('tb'); }); (copy.img || []).forEach(im => { im.id = uid('im'); });
  n.pages.splice(i + 1, 0, copy); afterPages(copy.slot); toast(t('page.duplicated', { n: i + 1 }));
}
function movePage(slot, to) {
  const n = note(); const from = posOf(n, slot); to = clamp(to, 0, n.pages.length - 1); if (from === to) return; snapshot();
  const [pg] = n.pages.splice(from, 1); n.pages.splice(to, 0, pg); afterPages(slot, true); toast(t('page.moved', { a: from + 1, b: to + 1 }));
}
function deletePage(slot) {
  const n = note(); if (n.kind !== 'note' || n.pages.length < 2) return; snapshot(); const i = posOf(n, slot);
  n.pages.splice(i, 1); n.bookmarks = n.bookmarks.filter(b => b !== slot); afterPages(n.pages[Math.min(i, n.pages.length - 1)].slot);
  notice(t('page.deleted', { n: i + 1 }), t('tool.undo'), undo);
}
function clearPage(slot) { const n = note(), pg = pageOf(n, slot); if (!pg.ink.length) { toast(t('eraser.nothing')); return; } snapshot(); pg.ink = []; touch(n); refreshPage(slot); refreshToolbar(); save(); }
function afterPages(focus, keepScroll) {
  const n = note(); touch(n); R.sel = null; const c = $('#canvas'); const st = c ? c.scrollTop : 0;
  if (railShown() && !$('.rail')) { render(); } else { buildPages(); refreshRail(); }
  const c2 = $('#canvas'); if (c2) c2.scrollTop = st;
  refreshToolbar(); if ($('.pm')) renderPM();
  requestAnimationFrame(() => { if (focus != null && !keepScroll) goToSlot(focus); else { R.visibleSlot = null; updateVisible(); } });
  save();
}
function pageActions(anchor, slot) {
  const n = note(), pos = posOf(n, slot);
  menu(anchor, [
    [{ label: t('page.after'), icon: 'file-plus', run: () => insertPage(pos + 1) }, { label: t('page.before'), icon: 'file-plus', run: () => insertPage(pos) }, { label: t('page.duplicate'), icon: 'copy-plus', run: () => duplicatePage(slot) }],
    [{ label: t('page.earlier'), icon: 'chevron-left', disabled: pos === 0, run: () => movePage(slot, pos - 1) }, { label: t('page.later'), icon: 'chevron-right', disabled: pos === n.pages.length - 1, run: () => movePage(slot, pos + 1) },
     { label: t('page.move_to'), icon: 'updown', disabled: n.pages.length < 2, run: () => askText(t('page.move_prompt'), String(pos + 1), v => movePage(slot, (parseInt(v, 10) || 1) - 1)) }],
    n.kind === 'note' ? [{ label: t('page.clear'), icon: 'eraser', run: () => clearPage(slot) }, { label: t('page.delete'), icon: 'trash', danger: true, disabled: n.pages.length < 2, run: () => deletePage(slot) }] : null
  ], { width: 250, alignLeft: true });
}
function addPageMenu(anchor, atEnd) {
  const n = note(), mac = S.platform === 'mac';
  const pos = atEnd ? n.pages.length : posOf(n, curSlot()) + 1;
  menu(anchor, [[
    { label: t('addpage.blank'), icon: 'file-plus', run: () => insertPage(pos) },
    mac ? { label: t('addpage.duplicate'), icon: 'copy-plus', run: () => duplicatePage(curSlot()) } : null,
    n.kind === 'note' ? { label: t('addpage.images'), icon: 'image-plus', run: () => rvToast(t('rf.native_only')) } : null,
    n.kind === 'note' ? { label: t('addpage.pdf'), icon: 'file-text', run: () => rvToast(t('rf.native_only')) } : null
  ].filter(Boolean)], { width: 230, alignLeft: !!atEnd });
}
// Rail drag: one page, moved within the same note and saved once when it is dropped.
function bindRailDrag() {
  const list = $('#rail-list'); if (!list) return;
  list.addEventListener('pointerdown', e => {
    const th = e.target.closest('.thumb'); if (!th || e.target.closest('.tm')) return;
    const slot = +th.dataset.thumb; const y0 = e.clientY; let dragging = false; let target = null; const hold = e.pointerType === 'touch' ? setTimeout(() => { dragging = true; th.classList.add('dragging'); }, 320) : null;
    const move = ev => {
      if (!dragging && Math.abs(ev.clientY - y0) > 6 && e.pointerType !== 'touch') { dragging = true; th.classList.add('dragging'); }
      if (!dragging) return; ev.preventDefault();
      $$('.drop-line', list).forEach(x => x.remove());
      const ths = $$('.thumb', list); target = ths.length;
      for (let i = 0; i < ths.length; i++) { const r = ths[i].getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { target = i; break; } }
      const line = document.createElement('div'); line.className = 'drop-line';
      if (target < ths.length) list.insertBefore(line, ths[target]); else list.appendChild(line);
      const lr = list.getBoundingClientRect(); if (ev.clientY < lr.top + 30) list.scrollTop -= 8; if (ev.clientY > lr.bottom - 30) list.scrollTop += 8;
    };
    const up = () => {
      clearTimeout(hold); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      $$('.drop-line', list).forEach(x => x.remove()); th.classList.remove('dragging');
      if (dragging && target != null) { const n = note(); const from = posOf(n, slot); let to = target > from ? target - 1 : target; movePage(slot, to); }
      else if (!dragging) goToSlot(slot);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
}

/* ---- page manager (tablet) ---- */
function renderPM() {
  const n = note(); let pm = $('.pm'); const fresh = !pm;
  if (fresh) { pm = document.createElement('div'); pm.className = 'pm'; $('#app').insertBefore(pm, $('#ov')); }
  const cur = curSlot(); const picking = R.pmPick; const picked = R.pmPicked;
  const head = picking ? `<button class="ib" data-act="pm-pick-off" title="${esc(t('pm.done'))}">${ic('x')}</button><h2>${picked.size ? t('pm.selected', { n: picked.size }) : t('pm.select_pages')}</h2><button class="btn plain" data-act="pm-all">${picked.size === n.pages.length ? t('pm.none') : t('pm.all')}</button><button class="btn outline" data-act="pm-dup" ${picked.size ? '' : 'disabled'}>${ic('copy-plus', 's18')}${t('pm.duplicate')}</button>${n.kind === 'note' ? `<button class="btn danger" data-act="pm-del" ${picked.size && picked.size < n.pages.length ? '' : 'disabled'}>${ic('trash', 's18')}${t('pm.delete')}</button>` : ''}`
    : `<button class="ib" data-act="pm-close" title="${esc(t('c.close'))}">${ic('arrow-left')}</button><h2>${t('pm.title')}  ${posOf(n, cur) + 1} / ${n.pages.length}</h2><input class="field" id="pm-num" style="width:96px;text-align:center" placeholder="${esc(t('pm.number'))}" inputmode="numeric"><button class="btn outline" data-act="pm-go">${t('c.go')}</button><button class="btn plain" data-act="pm-pick">${ic('square-check', 's18')}${t('pm.select')}</button>`;
  pm.innerHTML = `<div class="pm-head">${head}</div>${picking && n.kind === 'pdf' ? `<p class="pm-note">${t('pm.pdf_note')}</p>` : ''}<div class="pm-grid" id="pm-grid">${n.pages.map((pg, i) => `<div class="pm-cell${pg.slot === cur ? ' cur' : ''}${picked.has(pg.slot) ? ' on' : ''}" data-pm="${pg.slot}"><div class="tp">${thumbSVG(n, pg)}</div>${picking ? `<span class="ck">${picked.has(pg.slot) ? ic('check', 's16') : ''}</span>` : `<button class="tm" data-act="page-menu" data-slot="${pg.slot}" title="${esc(t('page.menu', { n: i + 1 }))}">${ic('more', 's18')}</button>`}<div class="tn">${i + 1}</div></div>`).join('')}${picking ? '' : `<button class="pm-add" data-act="pm-add" style="aspect-ratio:${n.pages[0].w}/${n.pages[0].h}" title="${esc(t('pm.add'))}">${ic('plus', 's26')}</button>`}</div>`;
  bindPMDrag();
}
function bindPMDrag() {
  const grid = $('#pm-grid'); if (!grid) return;
  grid.addEventListener('pointerdown', e => {
    const cell = e.target.closest('.pm-cell'); if (!cell || e.target.closest('.tm')) return;
    const slot = +cell.dataset.pm; const x0 = e.clientX, y0 = e.clientY; let dragging = false, target = null;
    const hold = e.pointerType === 'touch' ? setTimeout(() => { dragging = true; cell.classList.add('dragging'); }, 330) : null;
    const move = ev => {
      if (!dragging && e.pointerType !== 'touch' && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { dragging = true; cell.style.opacity = '.4'; }
      if (!dragging) return;
      $$('.pm-cell', grid).forEach(x => x.classList.remove('drop-before'));
      const cells = $$('.pm-cell', grid); target = cells.length; let best = Infinity;
      cells.forEach((cl, i) => { const r = cl.getBoundingClientRect(); const d = Math.hypot(ev.clientX - (r.left + r.width * 0.2), ev.clientY - (r.top + r.height / 2)); if (d < best) { best = d; target = ev.clientX < r.left + r.width / 2 ? i : i + 1; } });
      if (cells[target]) cells[target].classList.add('drop-before');
    };
    const up = () => {
      clearTimeout(hold); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      cell.style.opacity = ''; $$('.pm-cell', grid).forEach(x => x.classList.remove('drop-before'));
      const n = note();
      if (dragging && target != null) { const from = posOf(n, slot); movePage(slot, target > from ? target - 1 : target); return; }
      if (R.pmPick) { if (R.pmPicked.has(slot)) R.pmPicked.delete(slot); else R.pmPicked.add(slot); renderPM(); }
      else { closePM(); goToSlot(slot); }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
}
function closePM() { const pm = $('.pm'); if (pm) pm.remove(); R.pmPick = false; R.pmPicked = new Set(); }

/* ============================== AI panel ============================== */
function sessionsFor(noteId) { return S.chat.sessions.filter(s => s.scope === noteId); }
function curSession() {
  const n = note(); const ch = S.chat;
  const id = ch.perNote ? ch.cur[n.id] : ch.shared;
  let s = ch.sessions.find(x => x.id === id);
  if (!s) { s = sessionsFor(n.id)[0] || newSession(n.id, true); if (ch.perNote) ch.cur[n.id] = s.id; else ch.shared = s.id; }
  return s;
}
function newSession(scope, quiet) { const s = { id: uid('c'), scope, title: '', created: Date.now(), turns: [] }; S.chat.sessions.unshift(s); if (!quiet) { if (S.chat.perNote) S.chat.cur[scope] = s.id; else S.chat.shared = s.id; } return s; }
function sessionTitle(s) { if (s.title) return s.title; if (s.turns.length) return s.turns[0].question.replace(/\s+/g, ' ').slice(0, 40); return t('chat.new_title'); }
function selectSession(id) { const s = S.chat.sessions.find(x => x.id === id); if (!s) return; if (S.chat.perNote) S.chat.cur[note().id] = id; else S.chat.shared = id; R.listOpen = false; save(); }
function providerName(p) { return { openai: 'OpenAI', chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini' }[p]; }
function providerLabel(p) { return { openai: 'OpenAI API', chatgpt: S.lang === 'ko' ? 'ChatGPT 로그인' : 'ChatGPT sign-in', claude: 'Claude API', gemini: 'Gemini API' }[p]; }
function providerReady(p) { return !!S.set.providers[p] && !(p === 'gemini' && S.platform === 'mac'); }
function ensureProvider() { const ch = S.chat; if (providerReady(ch.provider)) return true; const any = ['openai', 'chatgpt', 'claude', 'gemini'].find(providerReady); if (any) { ch.provider = any; return true; } return false; }
function modelText() { return ensureProvider() ? `${providerName(S.chat.provider)} · ${S.chat.model}` : null; }
function aiHTML() {
  const n = note(), s = curSession(), mac = S.platform === 'mac';
  const left = S.ed.aiSide === 'left';
  const head = `<div class="ai-head">
    <button class="sess-btn" data-act="sess-list" aria-expanded="${R.listOpen}" data-change="6" title="${esc(t('chat.sessions'))}">${ic(R.listOpen ? 'chevron-left' : 'list', 's20')}<span style="min-width:0"><span class="st">${esc(R.listOpen ? t('chat.sessions') : sessionTitle(s))}</span>${R.listOpen ? '' : `<span class="ss">${esc(n.title)} · ${t('chat.list_questions', { n: s.turns.length })}</span>`}</span>${R.listOpen ? '' : ic('chevron-down', 's16')}</button>
    <button class="ib" data-act="sess-new" title="${esc(t('chat.new'))}" aria-label="${esc(t('chat.new'))}">${ic('plus', 's20')}</button>
    <button class="ib" data-act="ai-menu" title="${esc(t('chat.tools'))}" aria-label="${esc(t('chat.tools'))}">${ic('wand', 's20')}</button>
    <button class="ib" data-act="ai-flip" title="${esc(t(left ? 'chat.flip_right' : 'chat.flip_left'))}" aria-label="${esc(t(left ? 'chat.flip_right' : 'chat.flip_left'))}">${ic(left ? 'sidebar-r' : 'panel-left', 's20')}</button>
    <button class="ib" data-act="ai-close" title="${esc(t('chat.close'))}" aria-label="${esc(t('chat.close'))}">${ic('x', 's20')}</button></div>`;
  if (R.listOpen) return head + sessionListHTML();
  return head + `<div class="ai-body" id="ai-body">${turnsHTML(s)}</div>${footHTML(s)}`;
}
function turnsHTML(s) {
  if (!s.turns.length) return `<div class="ai-empty"><b>${t('chat.empty_title')}</b><span>${t('chat.empty_body')}</span></div>`;
  return s.turns.map(tn => {
    const isCatch = tn.catchUp;
    const q = isCatch ? t('rec.missed_q') : tn.question;
    const metaParts = [tn.by, new Date(tn.at).toLocaleString(loc(), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })];
    if (tn.revisionOf) metaParts.push(t('chat.regenerated')); else if (tn.replyTo) metaParts.push(t('chat.followup'));
    const status = tn.status === 'pending' ? '' : tn.status === 'interrupted' ? `<span class="st-stop">${t('chat.stopped')}</span>` : tn.status === 'failed' ? `<span class="st-stop">${t('chat.failed')}</span>` : '';
    const n = S.notes.find(x => x.id === tn.source);
    const pagePos = n && tn.pageSlot != null ? posOf(n, tn.pageSlot) + 1 : 0;
    const body = tn.status === 'pending' ? `<div class="waiting"><i></i><i></i><i></i>${t('chat.waiting')}</div>` : tn.answer ? `<div class="ans">${md(tn.answer)}</div>` : `<div class="ans muted">${t('chat.no_answer')}</div>`;
    const acts = tn.status === 'pending' ? '' : `<div class="acts">${pagePos ? `<button class="btn" data-act="turn-page" data-t="${tn.id}">${ic('file-text', 's16')}${t('chat.open_page', { n: pagePos })}</button>` : ''}<button class="btn" data-act="turn-copy" data-t="${tn.id}">${ic('copy', 's16')}${t('chat.copy')}</button><button class="btn" data-act="turn-memo" data-t="${tn.id}">${ic('sticky', 's16')}${t('chat.memo')}</button><button class="btn" data-act="turn-again" data-t="${tn.id}">${ic('refresh', 's16')}${t('chat.again')}</button><button class="btn" data-act="turn-reply" data-t="${tn.id}">${ic('reply', 's16')}${t('chat.reply')}</button></div>`;
    return `<div class="turn" id="turn-${tn.id}"><div class="q${R.turnFocus === tn.id ? ' hl' : ''}">${esc(q)}</div><div class="meta">${metaParts.map(esc).join(' · ')}${status ? ' · ' + status : ''}</div>${body}${acts}</div>`;
  }).join('') + '<div class="jumps"></div>';
}
function footHTML(s) {
  const ch = S.chat, n = note(), slot = curSlot(); const mac = S.platform === 'mac';
  const sending = R.sending && R.sending.session === s.id;
  const reply = ch.replyTo && s.turns.find(x => x.id === ch.replyTo);
  const quick = ['summary', 'translate', 'simple', 'key', 'solve', 'proof', 'quiz'].map(k => `<button class="qchip" data-act="quick" data-k="${k}">${t('chat.q_' + ({ summary: 'summary', translate: 'translate', simple: 'simple', key: 'key', solve: 'solve', proof: 'proof', quiz: 'quiz' }[k]))}</button>`).join('');
  const chip = (k, label, desc, icon) => `<button class="cchip" data-act="ctx" data-k="${k}" aria-pressed="${!!ch.ctx[k]}" title="${esc(desc)}"><span class="mk">${ch.ctx[k] ? ic('check', 's16') : ''}</span>${ic(icon, 's16')}${esc(label)}</button>`;
  const first = ch.ctx.range && R.range ? chip('range', t('chat.ctx_range'), t('chat.ctx_range_d'), 'scan-text') : chip('screen', t('chat.ctx_screen'), t('chat.ctx_screen_d'), 'monitor');
  const chips = first + chip('note', ch.ctx.note ? t('chat.ctx_note_page', { n: posOf(n, slot) + 1 }) : t('chat.ctx_note'), t('chat.ctx_note_d'), 'notebook') + chip('pdf', t('chat.ctx_pdf'), t('chat.ctx_pdf_d'), 'file-text') +
    (!mac && ch.provider === 'openai' && providerReady('openai') ? chip('web', t('chat.ctx_web'), t('chat.ctx_web_d'), 'globe') : '');
  const mt = modelText();
  const draft = ch.drafts[s.id] || '';
  return `<div class="ai-foot">${reply ? `<div class="reply-to">${ic('reply', 's16')}<span>${esc(t('chat.reply_to', { q: reply.question }))}</span><button class="btn plain" style="height:28px;font-size:12px" data-act="reply-cancel">${t('c.cancel')}</button></div>` : ''}
    <div class="chips" role="group">${quick}</div><div class="cchips" role="group" data-change="7">${chips}</div>
    <div class="compose"><textarea id="ai-input" rows="2" placeholder="${esc(t('chat.ask_ph'))}" aria-label="${esc(t('chat.ask_ph'))}">${esc(draft)}</textarea>
    <div class="compose-row"><button class="model-pill${mt ? '' : ' need'}" data-act="model-menu" data-change="5" title="${esc(t('chat.sending_to'))}">${ic('sparkles', 's16')}<span>${esc(mt || t('chat.connect'))}</span>${ic('chevron-down', 's16')}</button>
    <button class="send${sending ? ' stop' : ''}" data-act="${sending ? 'stop' : 'send'}" title="${esc(t(sending ? 'chat.stop' : 'chat.send'))}" aria-label="${esc(t(sending ? 'chat.stop' : 'chat.send'))}">${ic(sending ? 'stop' : 'send', 's20')}</button></div></div></div>`;
}
function refreshAI() { const box = $('.ai'); if (!box) return; const body = $('#ai-body'); const st = body ? body.scrollTop : 0; const atEnd = body ? body.scrollTop + body.clientHeight >= body.scrollHeight - 30 : true; box.innerHTML = aiHTML(); afterAI(atEnd ? null : st); applyCompareMarks(); }
function refreshChips() { const box = $('.cchips'); if (!box) return; const tmp = document.createElement('div'); tmp.innerHTML = footHTML(curSession()); const nb = tmp.querySelector('.cchips'); if (nb) box.innerHTML = nb.innerHTML; }
function afterAI(scrollTo) {
  const ta = $('#ai-input');
  if (ta) { const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight) + 'px'; }; grow();
    ta.addEventListener('input', () => { S.chat.drafts[curSession().id] = ta.value; grow(); save(); });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendQuestion(ta.value); } }); }
  const body = $('#ai-body');
  if (body) {
    if (R.turnFocus) { const el = $('#turn-' + R.turnFocus); if (el) body.scrollTop = el.offsetTop - 12; setTimeout(() => { R.turnFocus = null; }, 1600); }
    else if (scrollTo != null) body.scrollTop = scrollTo; else body.scrollTop = body.scrollHeight;
    const jumps = () => { const j = $('.jumps', body); if (!j) return; const room = body.scrollHeight - body.clientHeight; j.style.position = 'sticky'; j.style.float = 'right'; j.style.bottom = '0'; j.innerHTML = (room > 40 && body.scrollTop > 40 ? `<button class="ib" data-act="ai-top" title="${esc(t('chat.to_top'))}">${ic('to-top', 's18')}</button>` : '') + (room > 40 && body.scrollTop < room - 40 ? `<button class="ib" data-act="ai-end" title="${esc(t('chat.to_end'))}">${ic('to-end', 's18')}</button>` : ''); };
    body.addEventListener('scroll', jumps, { passive: true }); jumps();
  }
  const sb = $('#sl-q'); if (sb) { sb.addEventListener('input', () => { R.listQ = sb.value; const pos = sb.selectionStart; refreshAI(); const s2 = $('#sl-q'); if (s2) { s2.focus(); s2.setSelectionRange(pos, pos); } }); }
}
function md(src) {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\$(.+?)\$/g, (m, x) => `<span class="math">${x.replace(/\^\{(.+?)\}/g, '<sup>$1</sup>')}</span>`);
  const lines = src.split('\n'); let out = '', list = null, table = [];
  const flushList = () => { if (list) { out += `</${list}>`; list = null; } };
  const flushTable = () => { if (table.length) { const rows = table.filter(r => !/^\|\s*-/.test(r)).map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim())); out += '<table>' + rows.map((r, i) => '<tr>' + r.map(c => i === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</table>'; table = []; } };
  lines.forEach(l => {
    if (/^\|/.test(l)) { flushList(); table.push(l); return; } flushTable();
    if (/^###\s/.test(l)) { flushList(); out += `<h4>${inline(l.slice(4))}</h4>`; }
    else if (/^\s*-\s/.test(l)) { if (list !== 'ul') { flushList(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(l.replace(/^\s*-\s/, ''))}</li>`; }
    else if (/^\s*\d+\.\s/.test(l)) { if (list !== 'ol') { flushList(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(l.replace(/^\s*\d+\.\s/, ''))}</li>`; }
    else if (!l.trim()) flushList();
    else { flushList(); out += `<p>${inline(l)}</p>`; }
  });
  flushList(); flushTable(); return out;
}
function sessionListHTML() {
  const n = note(), ch = S.chat, q = (R.listQ || '').trim().toLowerCase(); const mac = S.platform === 'mac';
  let pool = ch.perNote && !ch.allScope ? sessionsFor(n.id) : ch.sessions.slice();
  const cur = curSession();
  const last = s => (s.turns.length ? s.turns[s.turns.length - 1].at : s.created);
  pool = pool.filter(s => s.turns.length || s.id === cur.id).sort((a, b) => last(b) - last(a));
  let rows = '', hits = '';
  const row = s => { const nn = S.notes.find(x => x.id === s.scope); const lt = s.turns[s.turns.length - 1]; const prev = lt ? (lt.answer || (lt.status === 'interrupted' ? t('chat.stopped') : '')).replace(/[#*|$`]/g, '').replace(/\s+/g, ' ').slice(0, 90) : ''; return `<div class="srow${s.id === cur.id ? ' cur' : ''}"><button class="sb" data-act="sess-open" data-s="${s.id}"><b>${mark(sessionTitle(s), q)}</b>${prev ? `<span>${esc(prev)}</span>` : ''}<em>${esc(nn ? nn.title : '')} · ${timeLabel(last(s))} · ${t('chat.list_questions', { n: s.turns.length })}</em></button><button class="ib" data-act="sess-menu" data-s="${s.id}" title="${esc(sessionTitle(s))}">${ic('more', 's18')}</button></div>`; };
  if (q) {
    const titleHits = pool.filter(s => sessionTitle(s).toLowerCase().includes(q));
    rows = titleHits.map(row).join('');
    const turnHits = []; pool.forEach(s => s.turns.forEach(tn => { if ((tn.question + ' ' + tn.answer).toLowerCase().includes(q)) turnHits.push({ s, tn }); }));
    if (turnHits.length) hits = `<div class="slist-h">${t('chat.list_matches')}</div>` + turnHits.map(({ s, tn }) => { const src = (tn.question.toLowerCase().includes(q) ? tn.question : tn.answer).replace(/[#*|$`]/g, ''); const i = src.toLowerCase().indexOf(q); const snip = src.slice(Math.max(0, i - 30), i + 60); return `<div class="srow"><button class="sb" data-act="sess-open" data-s="${s.id}" data-t="${tn.id}"><b>${esc(sessionTitle(s))}</b><span>${mark(snip, q)}</span></button></div>`; }).join('');
    if (!rows && !hits) rows = `<div class="empty" style="padding:30px 10px">${t('chat.list_none')}</div>`;
  } else rows = pool.length ? pool.map(row).join('') : `<div class="empty" style="padding:30px 10px">${t('chat.list_empty')}</div>`;
  return `<div class="slist"><div class="slist-tools"><input class="field" id="sl-q" value="${esc(R.listQ || '')}" placeholder="${esc(t('chat.list_search'))}">
    <span class="lbl">${t('chat.mode_label')}</span><div class="seg"><button data-act="mode" data-v="keep" aria-pressed="${!ch.perNote}">${t('chat.mode_keep')}</button><button data-act="mode" data-v="note" aria-pressed="${ch.perNote}">${t('chat.mode_note')}</button></div>
    ${ch.perNote ? `<div class="seg"><button data-act="scope" data-v="note" aria-pressed="${!ch.allScope}">${t('chat.scope_note')}</button><button data-act="scope" data-v="all" aria-pressed="${ch.allScope}">${t('chat.scope_all')}</button></div>` : ''}</div>
    <div class="slist-body">${rows}${hits}</div></div>`;
}
function mark(text, q) { const s = esc(text); if (!q) return s; const i = text.toLowerCase().indexOf(q); if (i < 0) return s; return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length)); }
function sendQuestion(text, extra) {
  text = (text || '').trim(); if (!text) return;
  const n = note(); const ch = S.chat;
  if (!ensureProvider()) { toast(t('chat.connect')); openSettings('ai'); return; }
  if (R.sending) { toast(S.lang === 'ko' ? '앞 질문의 답을 기다리는 중이에요.' : 'Still waiting for the previous answer.'); return; }
  const s = curSession();
  const ctx = Object.keys(ch.ctx).filter(k => ch.ctx[k] && (k !== 'range' || R.range) && (k !== 'screen' || !(ch.ctx.range && R.range)));
  const turn = Object.assign({ id: uid('u'), question: text, answer: '', ctx, pageSlot: curSlot(), source: n.id, by: `${providerName(ch.provider)} · ${ch.model}`, at: Date.now(), status: 'pending', replyTo: ch.replyTo || undefined }, extra || {});
  s.turns.push(turn); ch.drafts[s.id] = ''; ch.replyTo = null;
  // Captured at send: the answer belongs to this session and note even if the panel moves on.
  R.sending = { session: s.id, turn: turn.id };
  R.sendT = setTimeout(stopSending, 2600);
  save(); refreshAI(); rvToast(t('rf.no_ai'));
}
function stopSending() { clearTimeout(R.sendT); const r = R.sending; if (!r) return; R.sending = null; const s = S.chat.sessions.find(x => x.id === r.session); const tn = s && s.turns.find(x => x.id === r.turn); if (tn) tn.status = 'interrupted'; save(); if (S.screen === 'editor') refreshAI(); }
function findTurn(id) { for (const s of S.chat.sessions) { const tn = s.turns.find(x => x.id === id); if (tn) return { s, tn }; } return null; }
function exportSession(s, fmt) {
  const nn = S.notes.find(x => x.id === s.scope); const title = sessionTitle(s);
  let out = '', mime = 'text/plain', ext = fmt;
  if (fmt === 'md') {
    out = `# ${title}\n\n${t('chat.export_note')} · ${nn ? nn.title : ''}\n\n` + s.turns.map((tn, i) => `## ${t('chat.export_q', { n: i + 1 })}\n\n${new Date(tn.at).toISOString()} · ${tn.by} · ${tn.status}\n\n${tn.question}\n\n### ${t('chat.export_a')}\n\n${tn.answer}\n`).join('\n');
    mime = 'text/markdown';
  } else if (fmt === 'txt') {
    out = `${title}\n${t('chat.export_note')}: ${nn ? nn.title : ''}\n\n` + s.turns.map((tn, i) => `[${t('chat.export_q', { n: i + 1 })}] ${new Date(tn.at).toLocaleString(loc())} · ${tn.by}\n${tn.question}\n\n[${t('chat.export_a')}]\n${tn.answer.replace(/^###\s/gm, '').replace(/\*\*/g, '').replace(/\$/g, '')}\n`).join('\n');
  } else {
    out = JSON.stringify({ id: s.id, title: s.title || null, ownerScope: 'note:' + s.scope, turns: s.turns.map(tn => ({ id: tn.id, question: tn.question, answer: tn.answer, createdAt: tn.at, by: tn.by, status: tn.status, sourceNoteId: tn.source, pageSlot: tn.pageSlot, replyTo: tn.replyTo || null, revisionOf: tn.revisionOf || null })) }, null, 2);
    mime = 'application/json';
  }
  const blob = new Blob([out], { type: mime + ';charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${title.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 40)}.${ext}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  rvToast(t('rf.exported', { fmt: { md: 'Markdown', txt: 'TXT', json: 'JSON' }[fmt] }));
}
function modelMenu(anchor) {
  const ch = S.chat, mac = S.platform === 'mac';
  const provs = ['openai', 'chatgpt', 'claude'].concat(mac ? [] : ['gemini']);
  menu(anchor, [
    provs.map(p => ({ label: providerLabel(p) + (providerReady(p) ? '' : ' ' + t('chat.not_connected')), chosen: ch.provider === p && providerReady(p), run: () => { if (!providerReady(p)) { toast(S.lang === 'ko' ? `${providerName(p)}를 먼저 연결해 주세요.` : `Connect ${providerName(p)} first.`); openSettings('ai'); return; } ch.provider = p; save(); refreshAI(); } })),
    [{ label: t('chat.model', { m: ch.model }), icon: 'sparkles', more: true, run: () => modelDialog() }, { label: t('chat.effort', { e: effortName(ch.effort) }), icon: 'refresh', more: true, run: () => effortDialog() }],
    [{ label: t('chat.references'), checked: ch.references, keep: true, run: b => { ch.references = !ch.references; b.querySelector('.sw').setAttribute('aria-checked', ch.references); save(); } }].concat(mac ? [{ label: t('chat.web_option'), checked: ch.ctx.web, keep: true, run: b => { ch.ctx.web = !ch.ctx.web; b.querySelector('.sw').setAttribute('aria-checked', ch.ctx.web); save(); } }] : []),
    [{ label: t('chat.settings'), icon: 'settings', run: () => openSettings('ai') }]
  ], { width: 300, alignLeft: true });
}
function effortName(e) { const ko = { auto: '자동', low: '낮음', medium: '보통', high: '높음' }, en = { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High' }; return (S.lang === 'ko' ? ko : en)[e] || e; }
function modelDialog(after) {
  const models = ['sample-model', 'sample-model-mini', 'sample-vision', 'sample-reasoning'];
  dialog({ title: t('chat.model_title', { p: providerName(S.chat.provider) }), body: `<input class="field" id="mdl-q" style="margin:10px 0 6px" placeholder="${esc(t('chat.model_search'))}"><div id="mdl-list"></div>`, buttons: [{ label: t('c.close') }],
    mount: el => { const draw = () => { const q = el.querySelector('#mdl-q').value.toLowerCase(); el.querySelector('#mdl-list').innerHTML = models.filter(m => m.includes(q)).map(m => `<button class="radio" data-m="${m}" aria-checked="${S.chat.model === m}"><i></i>${m}</button>`).join('') || `<p>${t('chat.list_none')}</p>`; }; draw(); el.querySelector('#mdl-q').addEventListener('input', draw); el.querySelector('#mdl-list').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; S.chat.model = b.dataset.m; save(); closeOverlays(); refreshAI(); if (after) after(); }); } });
}
function effortDialog() {
  dialog({ title: t('chat.effort_title'), body: ['auto', 'low', 'medium', 'high'].map(e => `<button class="radio" data-e="${e}" aria-checked="${S.chat.effort === e}"><i></i>${effortName(e)}</button>`).join(''), buttons: [{ label: t('c.cancel') }],
    mount: el => el.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (!b) return; S.chat.effort = b.dataset.e; save(); closeOverlays(); }) });
}
function aiMenu(anchor) {
  menu(anchor, [
    [S.ed.aiOpen ? { label: t('ai.menu_close'), icon: 'x', run: () => { S.ed.aiOpen = false; save(); render(); } } : { label: t('ai.menu_open'), icon: 'message', run: () => { S.ed.aiOpen = true; save(); render(); } },
     { label: t('ai.menu_range'), icon: 'scan-text', run: () => setTool('select') }],
    [{ label: t('ai.menu_translate'), icon: 'languages', checked: false, run: () => rvToast(t('rf.native_only')) }],
    [{ label: t('ai.menu_ink'), icon: 'type', run: () => rvToast(t('rf.native_only')) }, { label: t('ai.menu_ocr'), icon: 'scan-line', run: () => ocrPage() }, { label: t('ai.menu_assist'), icon: 'wand', run: () => rvToast(t('rf.not_drawn')) }]
  ], { width: 288 });
}
function ocrTextIn(slot, rect) {
  const el = pageEl(slot); if (!el) return [];
  const pg = pageOf(note(), slot); const out = [];
  $$('text', el.querySelector('g.bgc')).forEach(tx => { const bb = textBox(el, pg, tx); if (!bb) return; if (!rect || (bb.x < rect.x + rect.w && bb.x + bb.w > rect.x && bb.y < rect.y + rect.h && bb.y + bb.h > rect.y)) out.push({ y: bb.y, x: bb.x, s: tx.textContent }); });
  // same line = baselines within a few units; reading order is top-to-bottom, then left-to-right
  out.sort((a, b) => (Math.abs(a.y - b.y) < 6 ? a.x - b.x : a.y - b.y)); return out.map(o => o.s);
}
function ocrDialog(lines, slot, rect) {
  if (!lines.length) { toast(t('ocr.none')); return; }
  const text = lines.join('\n');
  dialog({ title: t('ocr.title'), body: `<p>${t('ocr.from_pdf')}</p><textarea class="field" rows="7" style="margin-top:6px">${esc(text)}</textarea>`, width: 520,
    buttons: [{ label: t('c.close') }, { label: t('ocr.copy'), kind: 'outline', run: el => { try { navigator.clipboard.writeText(el.querySelector('textarea').value); } catch (e) { /* ignore */ } toast(t('c.copied')); } },
      { label: t('ocr.insert'), kind: 'primary', run: el => { const n = note(), pg = pageOf(n, slot); snapshot(); pg.tb = pg.tb || []; pg.tb.push({ id: uid('tb'), x: rect ? Math.min(rect.x, pg.w - 340) : 80, y: rect ? Math.min(rect.y + rect.h + 12, pg.h - 80) : 80, w: 320, text: el.querySelector('textarea').value, size: 20, color: '#202431', align: 'left' }); touch(n); refreshPage(slot); refreshToolbar(); save(); toast(t('toast.saved_box')); } }] });
}
function ocrPage() { const slot = curSlot(); ocrDialog(ocrTextIn(slot, null), slot, null); }

/* ============================== settings ============================== */
function openSettings(section) {
  if (section) S.set.section = section;
  if (S.platform === 'mac') { S.macSettings = true; render(); return; }
  if (S.screen !== 'settings') S.back = S.screen; S.screen = 'settings'; render();
}
function radios(name, opts, cur, local) { return opts.map(o => `<button class="radio"${local ? '' : ' data-act="set-radio"'} data-name="${name}" data-v="${o[0]}" aria-checked="${cur === o[0]}" role="radio"><i></i>${esc(o[1])}${o[2] ? `<small>${esc(o[2])}</small>` : ''}</button>`).join(''); }
function swRow(key, label, desc, on) { return `<div class="srow2"><div class="w"><h4 style="font-weight:550">${esc(label)}</h4>${desc ? `<p class="d">${esc(desc)}</p>` : ''}</div><button class="sw" role="switch" aria-checked="${!!on}" data-act="set-toggle" data-k="${key}" aria-label="${esc(label)}"></button></div>`; }
function langSystemName() { return S.lang === 'ko' ? '한국어' : 'English'; }
function languageSection(mac) {
  const st = S.set;
  return `<div class="card-s" data-change="2"><h3>${t('set.app_lang')}</h3><p class="d">${t('set.app_lang_d')}</p><div style="margin-top:8px">${radios('uiLang', [['system', t('set.language_system'), t('set.lang_system_now', { l: langSystemName() })], ['ko', '한국어'], ['en', 'English']], st.uiLang)}</div><p class="d" style="margin-top:6px">${mac ? t('set.app_lang_mac') : t('set.app_lang_android')}</p></div>
  <div class="card-s"><h3>${t('set.recog')}</h3><p class="d">${t('set.recog_d')}</p>
    <div class="srow2"><div class="w"><h4>${t('set.speech')}</h4><p class="d">${t('set.speech_d')}</p></div></div>
    <div>${radios('speech', [['ko', '한국어'], ['en', 'English'], ['mixed', t('dict.mixed')]], st.speech)}</div>
    <div class="srow2"><div class="w"><h4>${t('set.ink')}</h4><p class="d">${t('set.ink_d')}</p></div><span class="v">${t('set.ink_v')}</span></div>
    <div class="srow2"><div class="w"><h4>${t('set.ocr_lang')}</h4></div><span class="v">${t('set.ocr_v')}</span></div>
    <div class="srow2"><div class="w"><h4>${t('set.translate_to')}</h4><p class="d">${t('set.translate_to_d')}</p></div><select class="field" style="width:150px" data-act="set-select" data-k="translateTo">${['ko', 'en', 'ja', 'zh'].map(l => `<option value="${l}"${st.translateTo === l ? ' selected' : ''}>${t('set.lang_' + l)}</option>`).join('')}</select></div></div>`;
}
function displaySection() { const st = S.set; return `<div class="card-s"><h3>${t('set.screen')}</h3>${radios('screen', [['system', t('set.screen_system')], ['light', t('set.screen_light')], ['dark', t('set.screen_dark')]], st.screen)}${swRow('noteDark', t('set.note_dark'), t('set.note_dark_d'), st.noteDark)}</div>`; }
function aiSection(mac) {
  const st = S.set; const card = (p, extra) => {
    const ready = providerReady(p); const chat = p === 'chatgpt'; const gem = p === 'gemini';
    if (gem && mac) return '';
    const status = chat ? (ready ? t('set.chatgpt_in') : t('set.chatgpt_d')) : ready ? t('set.key_saved') : t('set.key_needed');
    const ctl = chat ? (ready ? `<button class="btn outline" data-act="prov-off" data-p="${p}">${t('set.disconnect')}</button>` : `<button class="btn primary" data-act="prov-on" data-p="${p}">${t('set.chatgpt_sign')}</button>`) :
      `<input class="field" type="password" autocomplete="off" style="max-width:260px" placeholder="${esc(t('set.key_field', { p: providerName(p) }))}" data-key="${p}"><button class="btn primary" data-act="prov-on" data-p="${p}">${t('set.key_save')}</button>${ready ? `<button class="btn danger" data-act="prov-off" data-p="${p}">${t('set.key_remove')}</button>` : ''}`;
    return `<div class="card-s"><div class="prov"><h3 style="flex:1">${esc(providerLabel(p))}</h3>${ready ? '<span class="dot okdot"></span>' : ''}<span class="st">${esc(status)}</span></div>${gem ? `<p class="d">${t('set.gemini_tablet')}</p>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${ctl}</div>${ready && !chat ? `<div class="srow2"><div class="w"><h4>${t('set.model')}</h4></div><span class="v">${esc(S.chat.provider === p ? S.chat.model : 'sample-model')}</span><button class="btn outline" data-act="native-models">${t('set.refresh_models')}</button></div>` : ''}${extra || ''}</div>`;
  };
  return `<p class="d" style="margin:0 2px 12px;color:var(--muted);font-size:13px">${t('set.ai_d')}</p>` + card('openai', providerReady('openai') ? swRow('keepOpenAI', t('set.keep_openai'), t('set.keep_openai_d'), st.keepOpenAI) : '') + card('chatgpt') + card('claude') + card('gemini');
}
function syncSection() {
  const st = S.set, sync = syncLabel(); const connected = S.sync !== 'none';
  const check = (k, label) => `<label class="chk"><input type="checkbox" data-act="set-check" data-k="${k}" ${st[k] ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  const delay = `<select class="field" style="width:110px;height:36px" data-act="set-select" data-k="idleSeconds" aria-label="${esc(t('set.sync_idle_delay'))}" ${st.autoSync && st.idleSync ? '' : 'disabled'}>${Array.from({ length: 60 }, (_, i) => (i + 1) * 5).map(v => `<option value="${v}"${+st.idleSeconds === v ? ' selected' : ''}>${t('set.sync_seconds', { n: v })}</option>`).join('')}</select>`;
  return `<div class="card-s"><h3>${t('set.sec_sync')}</h3><p class="d">${t('set.sync_d')}</p>
    ${check('autoSync', t('set.auto_sync'))}
    ${st.autoSync ? `<div class="sub-opts"><div class="opt-row">${check('idleSync', t('set.sync_when_idle'))}<span class="grow"></span>${delay}</div>${check('onLeave', t('set.sync_on_leave'))}${check('onExit', t('set.sync_on_exit'))}${check('onScreenOff', t('set.sync_on_screen_off'))}<p class="d small">${t('set.sync_exit_note')}</p></div>` : ''}
    ${check('allowMobile', t('set.sync_allow_mobile'))}<p class="d small">${t('set.sync_metered_note')}</p>
    <div class="srow2" style="margin-top:8px"><div class="w"><h4>${t('set.drive')}</h4><p class="d">${connected ? 'student@example.com' : t('set.not_connected')}</p></div>${connected ? `<button class="btn outline" data-act="sync-off">${t('set.disconnect')}</button>` : `<button class="btn primary" data-act="sync-on">${t('set.connect_google')}</button>`}</div>
    ${connected ? `<div class="srow2"><div class="w"><h4>${t('set.crypto')}</h4><p class="d">${t('set.crypto_off')}</p></div><button class="btn outline" data-act="native">${t('set.crypto_on_btn')}</button></div>
    <div class="srow2"><div class="w"><h4>${t('set.drive_only')}</h4><p class="d">${t('set.drive_only_d')}</p></div></div>
    <div style="display:flex;align-items:center;gap:10px;padding-bottom:10px"><span class="d" style="font-size:14px">${t('set.drive_only_period')}</span><div class="seg">${[0, 1, 3, 6].map(m => `<button data-act="set-driveonly" data-v="${m}" aria-pressed="${st.driveOnly === m}">${m ? t('set.months', { n: m }) : t('set.drive_only_off')}</button>`).join('')}</div></div>` : ''}
    <div class="srow2"><div class="w"><h4>${t('set.webdav')}</h4><p class="d">${t('set.webdav_unused')}</p></div><button class="btn outline" data-act="webdav">${st.webdavOpen ? t('c.collapse') : t('c.open')}</button></div>
    ${st.webdavOpen ? `<p class="d">${t('set.webdav_d')}</p><div style="display:grid;gap:8px;margin:8px 0 12px"><input class="field" placeholder="https://"><input class="field" placeholder="${S.lang === 'ko' ? 'WebDAV 사용자 이름' : 'WebDAV user name'}"><input class="field" type="password" placeholder="${S.lang === 'ko' ? 'WebDAV 앱 비밀번호' : 'WebDAV app password'}"></div>` : ''}
    <div class="srow2"><div class="w" style="display:flex;align-items:center;gap:8px"><i class="dot" style="background:${sync.dot}"></i><span class="v">${esc(sync.text)}</span></div><button class="btn primary" data-act="sync-now" ${connected ? '' : 'disabled'}>${ic('cloud', 's18')}${t('set.sync_now')}</button></div>
    <p class="d">${t('set.sync_copies')}</p></div>`;
}
function updateSection(mac) { const st = S.set; return `<div class="card-s"><h3>${t('set.sec_update')}</h3><p class="d">${t('set.update_d')}</p><div class="srow2"><div class="w"><h4>${t('set.update_this')}</h4></div><span class="v">${mac ? '1.0 (build 192)' : '0.9.29 (39)'}</span></div>${swRow('autoUpdate', t('set.update_auto'), '', st.autoUpdate)}<div class="srow2"><div class="w"><p class="d">${mac ? t('set.update_mac_note') : t('set.update_note')}</p></div><button class="btn primary" data-act="update-check">${t('set.update_check')}</button></div></div>`; }
function ocrSection() { return `<div class="card-s"><h3>${t('set.ocr_title')}</h3><p class="d">${t('set.ocr_d')}</p></div>`; }
function translateSection() { return `<div class="card-s"><h3>${t('set.translate_title')}</h3><p class="d">${t('set.translate_d')}</p>${[['set.lang_en', 31], ['set.lang_ko', 29]].map(([k, mb]) => `<div class="srow2"><div class="w">${esc(t('set.translate_model', { l: t(k), mb }))}</div><button class="btn outline" data-act="native">${t('c.delete')}</button></div>`).join('')}<button class="btn plain" data-act="gnotice">${t('set.translate_notice')}</button></div>`; }
const SECTIONS = [['language', 'languages'], ['ai', 'sparkles'], ['display', 'monitor'], ['sync', 'cloud'], ['update', 'refresh'], ['ocr', 'scan-text'], ['translate', 'languages']];
function renderSettings(app) {
  const sec = S.set.section;
  const name = k => t({ language: 'set.sec_language', ai: 'set.sec_ai', display: 'set.sec_display', sync: 'set.sec_sync', update: 'set.sec_update', ocr: 'set.sec_ocr', translate: 'set.sec_translate' }[k]);
  const pane = { language: languageSection(false), ai: aiSection(false), display: displaySection(), sync: syncSection(), update: updateSection(false), ocr: ocrSection(), translate: translateSection() }[sec];
  app.insertAdjacentHTML('beforeend', `<div class="set"><div class="set-bar"><button class="ib" data-act="settings-close" title="${esc(t('set.close'))}">${ic('arrow-left')}</button><h2>${t('set.title')}</h2></div><div class="set-split"><nav class="set-nav">${SECTIONS.map(([k, icn]) => `<button class="re${sec === k ? ' on' : ''}" data-act="set-sec" data-k="${k}" data-sec="${k}"${k === 'language' ? ' data-change="2"' : ''}>${ic(icn)}<span>${esc(name(k))}</span></button>`).join('')}</nav><div class="set-pane" id="set-pane">${pane}</div></div></div>`);
}
function renderMacSettings(app) {
  const st = S.set; const connected = S.sync !== 'none';
  const grp = (h, inner, attrs) => `<div class="grp-h"${attrs || ''}>${esc(h)}</div><div class="grp">${inner}</div>`;
  app.insertAdjacentHTML('beforeend', `<div class="mac-set" role="dialog" aria-label="${esc(t('set.title'))}"><div class="mac-title"><span class="lights"><i data-act="mac-settings-close"></i><i></i><i></i></span>${t('set.title')}</div><div class="body">
    ${grp(t('set.sec_language'), `<div data-change="2" data-sec="language"><div class="srow2"><div class="w"><h4>${t('set.app_lang')}</h4><p class="d">${t('set.app_lang_d')}</p></div></div>${radios('uiLang', [['system', t('set.language_system'), t('set.lang_system_now', { l: langSystemName() })], ['ko', '한국어'], ['en', 'English']], st.uiLang)}<p class="d" style="margin:4px 0 8px">${t('set.app_lang_mac')}</p></div><div class="srow2"><div class="w"><h4>${t('set.translate_to')}</h4></div><select class="field" style="width:140px" data-act="set-select" data-k="translateTo">${['ko', 'en', 'ja', 'zh'].map(l => `<option value="${l}"${st.translateTo === l ? ' selected' : ''}>${t('set.lang_' + l)}</option>`).join('')}</select></div>`)}
    ${grp(t('set.sec_account'), `<div class="srow2"><div class="w"><h4>${connected ? t('set.account_connected') : t('set.not_connected')}</h4><p class="d">${connected ? 'student@example.com' : ''}</p></div>${connected ? `<button class="btn danger" data-act="sync-off">${t('set.mac_disconnect')}</button>` : `<button class="btn primary" data-act="sync-on">${t('set.connect_google')}</button>`}</div><p class="d" style="padding-bottom:4px">${t('set.mac_disconnect_d')}</p><p class="d" data-change="11" style="padding-bottom:10px">${t('set.mac_publish')}</p>`)}
    ${connected ? grp(t('set.auto_sync'), `<div class="srow2"><div class="w"><h4>${t('set.auto_sync')}</h4></div><button class="sw" role="switch" aria-checked="${st.autoSync}" data-act="set-toggle" data-k="autoSync" aria-label="${esc(t('set.auto_sync'))}"></button></div><div class="srow2"><div class="w"><h4>${t('set.mac_idle', { n: st.idleSeconds })}</h4></div><select class="field" style="width:110px" data-act="set-select" data-k="idleSeconds">${Array.from({ length: 60 }, (_, i) => (i + 1) * 5).map(v => `<option value="${v}"${+st.idleSeconds === v ? ' selected' : ''}>${t('set.sync_seconds', { n: v })}</option>`).join('')}</select></div>${swRow('allowMobile', t('set.mac_metered'), '', st.allowMobile)}`) : ''}
    ${connected ? grp(t('set.drive_only'), `<div class="srow2"><div class="w"><p class="d">${t('set.drive_only_d')}</p></div></div><div style="padding-bottom:10px"><div class="seg">${[0, 1, 3, 6].map(m => `<button data-act="set-driveonly" data-v="${m}" aria-pressed="${st.driveOnly === m}">${m ? t('set.months', { n: m }) : t('set.drive_only_off')}</button>`).join('')}</div></div>`) + grp(t('set.mac_transcribe'), swRow('macTranscribe', t('set.mac_transcribe'), t('set.mac_transcribe_d'), st.macTranscribe)) : ''}
    ${grp('AI', `<p class="d" style="padding:8px 0 4px">${t('set.ai_d')}</p>` + ['openai', 'chatgpt', 'claude'].map(p => `<div class="srow2"><div class="w"><h4>${esc(providerLabel(p))}</h4><p class="d">${providerReady(p) ? (p === 'chatgpt' ? t('set.chatgpt_in') : t('set.key_saved')) : (p === 'chatgpt' ? t('set.chatgpt_d') : t('set.key_needed'))}</p></div>${!providerReady(p) && p !== 'chatgpt' ? `<input class="field" type="password" autocomplete="off" style="width:200px" placeholder="${esc(t('set.key_field', { p: providerName(p) }))}" data-key="${p}">` : ''}${providerReady(p) ? `<button class="btn outline" data-act="prov-off" data-p="${p}">${p === 'chatgpt' ? t('set.disconnect') : t('set.key_remove')}</button>` : `<button class="btn primary" data-act="prov-on" data-p="${p}">${p === 'chatgpt' ? t('set.chatgpt_sign') : t('set.key_save')}</button>`}</div>`).join(''))}
    ${grp(t('set.screen'), radios('screen', [['system', t('set.screen_system')], ['light', t('set.screen_light')], ['dark', t('set.screen_dark')]], st.screen) + swRow('noteDark', t('set.note_dark'), t('set.note_dark_d'), st.noteDark))}
    ${grp(t('set.sec_update'), `<div class="srow2"><div class="w"><h4>${t('set.update_this')}</h4></div><span class="v">1.0 (build 192)</span></div><div class="srow2"><div class="w"><p class="d">${t('set.update_mac_note')}</p></div><button class="btn outline" data-act="update-check">${t('set.update_check')}</button></div>`)}
    ${grp(t('set.sec_mac_notes'), `<div class="srow2"><div class="w"><h4>${t('library.all')}</h4></div><span class="v">${t('set.mac_notes_count', { n: S.notes.filter(n => !n.trashed).length })}</span><button class="btn outline" data-act="native">${t('set.mac_finder')}</button></div>`)}
    <div style="text-align:right;margin-top:16px"><button class="btn primary" data-act="mac-settings-close">${t('c.done')}</button></div></div></div>`);
}

/* ============================== recording (UI only) ============================== */
function startRec() { S.rec = { start: Date.now() }; rvToast(t('rf.no_rec')); render(); tickRec(); }
function tickRec() { clearInterval(R.recTimer); R.recTimer = setInterval(() => { const el = $('#rec-clock'); if (!S.rec) { clearInterval(R.recTimer); return; } if (el) el.textContent = clockText(Date.now() - S.rec.start); }, 1000); }
function stopRec() { S.rec = null; S.dict = false; clearInterval(R.recTimer); render(); rvToast(t('rf.no_rec')); }
function recMemo() {
  const slot = curSlot(); const n = note(); const at = clockText(Date.now() - S.rec.start); const tags = ['exam', 'replay', 'ask', 'hw']; let chosen = 'exam';
  dialog({ title: t('rec.memo_title'), body: `<p style="color:var(--accent);font-weight:600">${t('rec.memo_at', { t: at, n: posOf(n, slot) + 1 })}</p><div class="chips" style="margin:6px 0 8px">${tags.map(k => `<button class="qchip" data-tag="${k}" aria-pressed="${k === chosen}" style="${k === chosen ? 'background:var(--active);border-color:var(--active-2);color:var(--accent)' : ''}">${t('rec.tag_' + k)}</button>`).join('')}</div><textarea class="field" rows="3" placeholder="${esc(t('rec.memo_ph'))}"></textarea>`,
    buttons: [{ label: t('c.cancel') }, { label: t('rec.memo_put'), kind: 'primary', run: el => { const txt = el.querySelector('textarea').value.trim(); const pg = pageOf(n, slot); snapshot(); pg.tb = pg.tb || []; const y = Math.min(pg.h - 120, 90 + (pg.tb.filter(b => b.memo).length * 96)); pg.tb.push({ id: uid('tb'), x: pg.w - 330, y, w: 300, text: txt, stamp: `▶ ${at} · ${t('rec.tag_' + chosen)}`, size: 18, color: '#3a3000', memo: true, align: 'left' }); touch(n); refreshPage(slot); refreshToolbar(); save(); toast(t('toast.saved_box')); } }],
    mount: el => { el.addEventListener('click', e => { const b = e.target.closest('[data-tag]'); if (!b) return; chosen = b.dataset.tag; $$('[data-tag]', el).forEach(x => { const on = x.dataset.tag === chosen; x.setAttribute('aria-pressed', on); x.style.cssText = on ? 'background:var(--active);border-color:var(--active-2);color:var(--accent)' : ''; }); }); el.querySelector('textarea').focus(); } });
}

/* ============================== actions ============================== */
function setTool(tool) {
  const ed = S.ed; if (ed.tool === tool) return;
  if (R.editingTb) commitTextBox();
  if (tool === 'text' || tool === 'select') ed.before = ed.tool === 'text' || ed.tool === 'select' ? ed.before : ed.tool;
  ed.tool = tool; R.sel = null; hideSelBar(); if (tool !== 'select') R.range = null;
  save(); render();
  if (tool === 'text') toast(t('text.tap_hint'));
}
function toolCard(tool, anchor) {
  const ed = S.ed;
  if (tool === 'pen' || tool === 'highlighter') {
    const hl = tool === 'highlighter'; const size = hl ? ed.hlSize : ed.size; const max = hl ? 5 : 2; const palette = ['#ff3636', '#ff8a00', '#ffd43b', '#2ec4b6', '#3fa7ff', '#1447ff', '#7c4dff', '#252525', '#8a8f98', '#ffffff'];
    pop(anchor, `<div class="pop-head"><h3>${t(hl ? 'tool.highlighter' : 'pen.title')}</h3><span><button class="ib" data-c="pin" title="${esc(t('pen.pin'))}">${ic('star', 's20')}</button><button class="ib" data-c="x" title="${esc(t('c.close'))}">${ic('x', 's20')}</button></span></div>
      ${hl ? '' : `<div class="penrow">${BRUSHES.map(b => `<button data-b="${b}" class="${ed.brush === b ? 'on' : ''}">${ic('pen', 's26')}${t('pen.' + b)}</button>`).join('')}</div>`}
      <div class="slider"><button class="ib" data-c="minus">${ic('minus', 's18')}</button><input type="range" min="${hl ? 1 : 0.1}" max="${max}" step="0.05" value="${size}" aria-label="${esc(t('pen.size'))}"><b>${size.toFixed(2)}</b><button class="ib" data-c="plus">${ic('plus', 's18')}</button></div>
      ${hl ? '' : `<div class="seg" style="width:100%"><button style="flex:1" data-p="0" aria-pressed="${!ed.pressure}">${t('pen.fixed')}</button><button style="flex:1" data-p="1" aria-pressed="${ed.pressure}">${t('pen.pressure')}</button></div><div class="line-row" style="margin-top:6px"><span>${t('tool.shape')}</span><button class="sw" role="switch" data-c="shape" aria-checked="${ed.shape}"></button></div>`}
      <div class="palette">${palette.map(c => `<button data-col="${c}" class="${(hl ? ed.hlColor : ed.color) === c ? 'on' : ''}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>`, { width: 380, alignLeft: true,
      mount: el => {
        const range = el.querySelector('input[type=range]'), out = el.querySelector('.slider b');
        const setSize = v => { v = clamp(+v, +range.min, +range.max); if (hl) ed.hlSize = v; else ed.size = v; range.value = v; out.textContent = v.toFixed(2); save(); };
        range.addEventListener('input', () => setSize(range.value));
        el.addEventListener('click', e => {
          const b = e.target.closest('button'); if (!b) return;
          if (b.dataset.c === 'x') { closeOverlays(); refreshToolbar(); }
          else if (b.dataset.c === 'minus') setSize(+range.value - 0.05);
          else if (b.dataset.c === 'plus') setSize(+range.value + 0.05);
          else if (b.dataset.c === 'shape') { ed.shape = !ed.shape; b.setAttribute('aria-checked', ed.shape); save(); }
          else if (b.dataset.c === 'pin') { ed.pens.push(hl ? { hl: true, c: ed.hlColor, s: ed.hlSize } : { b: ed.brush, c: ed.color, s: ed.size }); save(); toast(t('pen.pinned')); }
          else if (b.dataset.b) { ed.brush = b.dataset.b; $$('[data-b]', el).forEach(x => x.classList.toggle('on', x === b)); save(); }
          else if (b.dataset.p) { ed.pressure = b.dataset.p === '1'; $$('[data-p]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); save(); }
          else if (b.dataset.col) { if (hl) ed.hlColor = b.dataset.col; else ed.color = b.dataset.col; $$('[data-col]', el).forEach(x => x.classList.toggle('on', x === b)); save(); }
        });
      }, onClose: refreshToolbar });
  } else if (tool === 'eraser') {
    pop(anchor, `<div class="pop-head"><h3>${t('eraser.title')}</h3><button class="ib" data-c="x">${ic('x', 's20')}</button></div>${radios('eraserArea', [['0', t('eraser.stroke')], ['1', t('eraser.area')]], ed.eraserArea ? '1' : '0', true)}<div class="muted" style="font-size:13px;margin-top:6px">${t('eraser.size')}</div><div class="slider"><input type="range" min="0" max="1" step="0.05" value="${ed.eraserSize}"></div><div class="line-row"><span>${t('eraser.hl_only')}</span><button class="sw" role="switch" data-c="hl" aria-checked="${ed.hlOnly}"></button></div><button class="btn outline" style="width:100%;justify-content:center;margin-top:8px" data-c="clear">${t('eraser.clear_page')}</button>`, { width: 320, alignLeft: true,
      mount: el => { el.querySelector('input').addEventListener('input', e => { ed.eraserSize = +e.target.value; save(); }); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c === 'x') closeOverlays(); else if (b.dataset.c === 'hl') { ed.hlOnly = !ed.hlOnly; b.setAttribute('aria-checked', ed.hlOnly); save(); } else if (b.dataset.name === 'eraserArea') { ed.eraserArea = b.dataset.v === '1'; $$('[data-name="eraserArea"]', el).forEach(x => x.setAttribute('aria-checked', x === b)); save(); } else if (b.dataset.c === 'clear') { const slot = curSlot(); const n = note(); if (!pageOf(n, slot).ink.length) { closeOverlays(); toast(t('eraser.nothing')); return; } dialog({ title: t('eraser.clear_confirm', { n: posOf(n, slot) + 1 }), message: t('eraser.clear_msg'), buttons: [{ label: t('c.cancel') }, { label: t('eraser.clear_ok'), kind: 'primary', run: () => clearPage(slot) }] }); } }); } });
  } else if (tool === 'lasso') {
    pop(anchor, `<div class="pop-head"><h3>${t('select.title')}</h3><button class="ib" data-c="x">${ic('x', 's20')}</button></div>${radios('lassoRect', [['0', t('select.free')], ['1', t('select.rect')]], ed.lassoRect ? '1' : '0', true)}<div class="line-row"><span>${t('select.partial')}</span><button class="sw" role="switch" data-c="partial" aria-checked="${ed.partial}"></button></div><div class="line-row"><span>${t('select.ratio')}</span><button class="sw" role="switch" data-c="ratio" aria-checked="${ed.keepRatio}"></button></div><div style="display:flex;gap:8px;margin-top:8px"><button class="btn outline" style="flex:1;justify-content:center" data-c="all">${ic('square-dashed', 's18')}${t('select.all')}</button><button class="btn outline" style="flex:1;justify-content:center" data-c="paste" ${R.clip ? '' : 'disabled'}>${ic('paste', 's18')}${t('tool.paste')}</button></div>`, { width: 330, alignLeft: true,
      mount: el => el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c === 'x') closeOverlays(); else if (b.dataset.c === 'partial') { ed.partial = !ed.partial; b.setAttribute('aria-checked', ed.partial); save(); } else if (b.dataset.c === 'ratio') { ed.keepRatio = !ed.keepRatio; b.setAttribute('aria-checked', ed.keepRatio); save(); } else if (b.dataset.name === 'lassoRect') { ed.lassoRect = b.dataset.v === '1'; $$('[data-name="lassoRect"]', el).forEach(x => x.setAttribute('aria-checked', x === b)); save(); } else if (b.dataset.c === 'all') { closeOverlays(); const slot = curSlot(); const pg = pageOf(note(), slot); R.sel = { slot, ink: pg.ink.map(s => s.id), tb: (pg.tb || []).map(x => x.id), img: (pg.img || []).map(x => x.id), box: null }; if (!R.sel.ink.length && !R.sel.tb.length && !R.sel.img.length) { R.sel = null; return; } computeBox(); refreshLayer(slot); showSelBar(); refreshToolbar(); } else if (b.dataset.c === 'paste') { closeOverlays(); paste(); } }) });
  }
}
function toolbarEditor() {
  const ed = S.ed; const name = k => t({ ai: 'tool.ai', fullscreen: 'tool.fullscreen', undo: 'tool.undo', redo: 'tool.redo', favorites: 'tool.favorites', color: 'tool.color', size: 'tool.size', shape: 'tool.shape', lock: 'tool.lock', finger: 'tool.finger' }[k]);
  const draw = el => {
    const on = ed.items, off = TOOL_ITEMS.filter(k => !on.includes(k));
    el.querySelector('#tbe').innerHTML = `<div class="muted" style="font-size:13px;margin:6px 0">${t('toolbar.fixed_note')}</div>` + on.map((k, i) => `<div class="line-row"><button class="sw" role="switch" aria-checked="true" data-off="${k}"></button><span style="flex:1">${esc(name(k))}</span><button class="ib" data-up="${i}" ${i ? '' : 'disabled'} title="${esc(t('toolbar.up'))}">${ic('chevron-up', 's18')}</button><button class="ib" data-down="${i}" ${i < on.length - 1 ? '' : 'disabled'} title="${esc(t('toolbar.down'))}">${ic('chevron-down', 's18')}</button></div>`).join('') + off.map(k => `<div class="line-row muted"><button class="sw" role="switch" aria-checked="false" data-on="${k}"></button><span style="flex:1">${esc(name(k))}</span></div>`).join('');
  };
  dialog({ title: t('tool.edit'), width: 460, body: `<div class="muted" style="font-size:13px;margin-top:8px">${t('toolbar.dock')}</div><div class="seg" style="margin:6px 0 10px">${['top', 'bottom', 'float'].map(d => `<button data-dock="${d}" aria-pressed="${ed.dock === d}">${t('toolbar.' + d)}</button>`).join('')}</div><div class="muted" style="font-size:13px">${t('toolbar.items')}</div><div id="tbe"></div>`,
    buttons: [{ label: t('toolbar.reset'), keep: true, run: el => { ed.items = DEFAULT_ITEMS.slice(); draw(el); save(); render(); toolbarEditor(); } }, { label: t('c.done'), kind: 'primary' }],
    mount: el => { draw(el); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.dock) { ed.dock = b.dataset.dock; ed.collapsed = false; save(); render(); toolbarEditor(); return; } if (b.dataset.off) ed.items = ed.items.filter(k => k !== b.dataset.off); else if (b.dataset.on) ed.items.push(b.dataset.on); else if (b.dataset.up) { const i = +b.dataset.up; [ed.items[i - 1], ed.items[i]] = [ed.items[i], ed.items[i - 1]]; } else if (b.dataset.down) { const i = +b.dataset.down; [ed.items[i + 1], ed.items[i]] = [ed.items[i], ed.items[i + 1]]; } else return; save(); draw(el); refreshToolbar(); }); } });
}
function pageJump(anchor) {
  const n = note(), total = n.pages.length, mac = S.platform === 'mac';
  const cur = () => posOf(n, curSlot()) + 1;
  pop(anchor, `<div class="jump-row"><button class="ib" data-j="-1" title="${esc(t('jump.prev'))}">${ic('chevron-left')}</button><input class="field" id="jump-n" value="${cur()}" inputmode="numeric" aria-label="${esc(t('jump.number'))}"><span class="muted" style="padding:0 6px">/ ${total}</span><button class="ib" data-j="1" title="${esc(t('jump.next'))}">${ic('chevron-right')}</button><button class="btn primary" data-j="go" style="margin-left:auto">${t('c.go')}</button></div><p class="d" id="jump-err" style="color:var(--danger);font-size:12.5px;margin:4px 0 0;min-height:16px"></p><div style="border-top:1px dashed var(--border);margin-top:4px;padding-top:4px">${mac ? '' : `<button class="mi" data-j="pm">${ic('grid', 's20')}<span class="lbl">${t('menu.pages')}</span></button>`}<button class="mi" data-j="rail">${ic('panel-left', 's20')}<span class="lbl">${t('menu.show_rail')}</span><span class="sw" role="switch" aria-checked="${railShown()}"></span></button></div>`, { width: 340,
    mount: el => { const inp = el.querySelector('#jump-n'); inp.select(); const go = v => { const k = parseInt(v, 10); if (!(k >= 1 && k <= total)) { el.querySelector('#jump-err').textContent = t('jump.range', { t: total }); return false; } goToSlot(n.pages[k - 1].slot); inp.value = k; return true; };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && go(inp.value)) closeOverlays(); });
      el.addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b) return; const j = b.dataset.j; if (j === 'go') { if (go(inp.value)) closeOverlays(); } else if (j === 'pm') { closeOverlays(); renderPM(); } else if (j === 'rail') { S.ed.railPref[S.platform] = !railShown(); save(); closeOverlays(); render(); } else go(clamp(cur() + +j, 1, total)); }); } });
}
function moreMenu(anchor) {
  const mac = S.platform === 'mac', ed = S.ed;
  const icons = [{ label: t('menu.save_pdf'), icon: 'file-down', run: () => rvToast(t('rf.no_export')) }, { label: t('menu.share'), icon: 'share', run: () => rvToast(t('rf.no_export')) }, { label: t('menu.print'), icon: 'printer', run: () => rvToast(t('rf.no_export')) }, { label: t('menu.settings'), icon: 'settings', run: () => openSettings() }];
  if (mac) return menu(anchor, [
    [{ label: t('menu.search'), icon: 'search', run: openSearch }, { label: t('menu.bookmarks'), icon: 'bookmark', run: () => bookmarkList(anchor) }, { label: t('menu.ask_ai'), icon: 'sparkles', run: () => { ed.aiOpen = true; save(); render(); } }],
    [{ label: t('menu.fullscreen'), icon: 'maximize', checked: R.macFull, run: () => { R.macFull = !R.macFull; render(); } }, { label: t('menu.show_rail'), icon: 'panel-left', checked: railShown(), run: () => { ed.railPref.mac = !railShown(); save(); render(); } },
     { label: t('menu.zoom_in'), icon: 'zoom-in', run: () => setZoom(ed.zoom * 1.25) }, { label: t('menu.zoom_out'), icon: 'zoom-out', run: () => setZoom(ed.zoom / 1.25) }, { label: t('menu.fit'), icon: 'square-dashed', disabled: Math.abs(ed.zoom - 1) < 0.005, run: () => setZoom(1) }],
    [{ label: t('menu.add_page'), icon: 'file-plus', more: true, run: () => addPageMenu(anchor) }, { label: t('menu.media'), icon: 'clip', run: () => rvToast(t('rf.not_drawn')) }]
  ], { icons, width: 280 });
  menu(anchor, [
    [{ label: t('menu.search'), icon: 'search', run: openSearch }, { label: t('menu.bookmarks'), icon: 'bookmark', run: () => bookmarkList(anchor) }, { label: t('menu.pages'), icon: 'grid', run: renderPM }, { label: t('menu.page_settings'), icon: 'settings', run: pageSettings }],
    [{ label: t('menu.fullscreen'), icon: 'maximize', run: () => { ed.full = true; render(); } }, { label: t('menu.show_rail'), icon: 'panel-left', checked: railShown(), run: () => { ed.railPref.tablet = !railShown(); save(); render(); } },
     { label: t('menu.finger'), icon: 'hand', checked: ed.finger, run: () => { ed.finger = !ed.finger; toast(t(ed.finger ? 'finger.on' : 'finger.off')); save(); refreshToolbar(); } },
     { label: t('menu.lock'), icon: 'lock', checked: ed.lock, run: () => { ed.lock = !ed.lock; toast(t(ed.lock ? 'lock.on' : 'lock.off')); save(); refreshToolbar(); } }, { label: t('menu.toolbar'), icon: 'toolbar-edit', run: toolbarEditor }],
    [{ label: t('menu.chats'), icon: 'history', run: () => { ed.aiOpen = true; R.listOpen = true; save(); render(); } }, { label: t('menu.artifacts'), icon: 'window', run: () => rvToast(t('rf.not_drawn')) }, { label: t('menu.media'), icon: 'clip', run: () => rvToast(t('rf.not_drawn')) }]
  ], { icons, width: 290 });
}
function insertMenu(anchor) {
  const mac = S.platform === 'mac';
  menu(anchor, [
    mac ? null : [{ label: S.rec ? t('insert.stop_record') : t('insert.record'), icon: 'mic', danger: !!S.rec, run: () => (S.rec ? stopRec() : startRec()) }, { label: t('insert.dictation'), icon: 'captions', checked: S.dict, run: () => { if (!S.rec) startRec(); S.dict = !S.dict; render(); } }],
    [{ label: t('insert.image'), icon: 'image', run: pickImage }, mac ? null : { label: t('insert.camera'), icon: 'camera', run: () => rvToast(t('rf.native_only')) },
     { label: t('insert.textbox'), icon: 'textbox', run: () => { setTool('text'); } }, { label: t('insert.artifact'), icon: 'window', run: () => rvToast(t('rf.not_drawn')) }, mac ? null : { label: t('insert.file'), icon: 'clip', run: () => rvToast(t('rf.native_only')) }].filter(Boolean),
    [{ label: t('insert.page'), icon: 'file-plus', more: true, run: () => addPageMenu(anchor) }]
  ], { width: 250 });
}
function pageSettings() {
  const ed = S.ed, n = note();
  dialog({ title: t('psettings.title'), width: 440, body: `<div class="muted" style="font-size:13px;font-weight:650;margin-top:8px">${t('psettings.turn')}</div>${radios('layout', [['vertical', t('psettings.vertical')], ['horizontal', t('psettings.horizontal')]], ed.layout, true)}${n.kind === 'note' ? `<div class="muted" style="font-size:13px;font-weight:650;margin-top:10px">${t('psettings.template')}</div><div class="seg" style="margin-top:6px">${['lines', 'grid', 'plain'].map(k => `<button data-tpl="${k}" aria-pressed="${(n.template || 'lines') === k}">${t('psettings.' + k)}</button>`).join('')}</div>` : ''}`,
    buttons: [{ label: t('c.done'), kind: 'primary' }],
    mount: el => el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.name === 'layout') { ed.layout = b.dataset.v; $$('[data-name="layout"]', el).forEach(x => x.setAttribute('aria-checked', x === b)); save(); const c = $('#canvas'); buildPages(); requestAnimationFrame(() => goToSlot(curSlot())); } if (b.dataset.tpl) { n.template = b.dataset.tpl; n.pages.forEach(p => { if (!p.src.t) p.src.tpl = b.dataset.tpl; }); $$('[data-tpl]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); save(); buildPages(); refreshRail(); } }) });
}
function bookmarkList(anchor) {
  const n = note(); const marked = n.pages.filter(p => n.bookmarks.includes(p.slot));
  if (!marked.length) { toast(t('editor.no_bookmarks')); return; }
  menu(anchor, [marked.map(p => ({ label: t('editor.page_unit', { n: posOf(n, p.slot) + 1 }), icon: 'bookmark-on', run: () => goToSlot(p.slot) }))], { width: 200 });
}
function toggleBookmark() {
  const n = note(), slot = curSlot(), pos = posOf(n, slot) + 1; const on = !n.bookmarks.includes(slot);
  n.bookmarks = on ? n.bookmarks.concat(slot) : n.bookmarks.filter(b => b !== slot);
  toast(t(on ? 'editor.bookmarked' : 'editor.unbookmarked', { n: pos })); save(); R.visibleSlot = null; updateVisible(); refreshRail();
}
function pickImage() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => { const n = note(), slot = curSlot(), pg = pageOf(n, slot); snapshot(); const w = pg.w * 0.42, h = w * img.height / img.width; pg.img = pg.img || []; pg.img.push({ id: uid('im'), x: (pg.w - w) / 2, y: Math.max(20, (pg.h - h) / 2), w, h, src: rd.result }); touch(n); refreshPage(slot); refreshToolbar(); save(); toast(t('toast.image_added')); }; img.src = rd.result; }; rd.readAsDataURL(f); };
  inp.click();
}
function libMoreMenu(anchor) {
  const mac = S.platform === 'mac', trash = S.lib.shelf === 'trash';
  const here = !RESERVED.includes(S.lib.shelf) ? S.lib.shelf : '';
  menu(anchor, [
    [{ label: t('library.select'), icon: 'square-check', disabled: !libNotes().length, run: () => startLibSel(null) }, { label: t('library.view'), icon: 'grid', more: true, run: () => viewMenu(anchor) }, { label: t('library.sort'), icon: 'sort', more: true, disabled: trash, run: () => sortMenu(anchor) }],
    trash ? [{ label: t('library.empty_trash'), icon: 'trash', danger: true, disabled: !S.notes.some(n => n.trashed), run: emptyTrash }] : null,
    !trash && mac ? [{ label: t('library.ai_chats'), icon: 'history', run: () => globalChats() }] : null,
    !trash ? [{ label: t('library.add_folder'), icon: 'folder-plus', run: () => addFolder(here) }, { label: t('library.manage_folders'), icon: 'folder', disabled: !S.folders.length, run: () => rvToast(t('rf.not_drawn')) }] : null,
    mac ? [{ label: t('library.refresh'), icon: 'refresh', run: () => rvToast(t('rf.no_sync')) }] : null
  ], { width: 268 });
}
function viewMenu(anchor) { menu(anchor, [['large', 'small', 'list', 'simple'].map(v => ({ label: t('library.view_' + v), chosen: S.lib.view === v, run: () => { S.lib.view = v; save(); render(); } }))], { width: 220 }); }
function sortMenu(anchor) {
  const L = S.lib;
  menu(anchor, [['recent', 'oldest', 'title', 'title_desc', 'pages'].map(v => ({ label: t('library.sort_' + v), chosen: L.sort === v, run: () => { L.sort = v; save(); render(); } })),
    [{ label: t('library.group_by_date'), checked: L.grouped, disabled: !(L.sort === 'recent' || L.sort === 'oldest'), run: () => { L.grouped = !L.grouped; save(); render(); } }, { label: t('library.fav_top'), checked: L.favTop, run: () => { L.favTop = !L.favTop; save(); render(); } }]], { width: 280 });
}
function addFolder(parent) { askText(t('library.add_folder'), '', v => { const path = (parent ? parent + '/' : '') + v.replace(/\//g, ' '); if (!S.folders.includes(path)) S.folders.push(path); S.folders.sort(); save(); render(); }); }
function emptyTrash() { dialog({ title: t('library.empty_trash'), buttons: [{ label: t('c.cancel') }, { label: t('c.delete'), kind: 'primary', run: () => { S.notes = S.notes.filter(n => !n.trashed); save(); render(); } }] }); }
function globalChats() {
  const all = S.chat.sessions.filter(s => s.turns.length).sort((a, b) => (b.turns.length ? b.turns[b.turns.length - 1].at : b.created) - (a.turns.length ? a.turns[a.turns.length - 1].at : a.created));
  dialog({ title: t('library.chats'), width: 560, body: `<div style="max-height:420px;overflow:auto;margin-top:8px">${all.map(s => { const nn = S.notes.find(x => x.id === s.scope); return `<div class="srow"><button class="sb" data-g="${s.id}"><b>${esc(sessionTitle(s))}</b><em>${esc(nn ? nn.title : '')} · ${t('chat.list_questions', { n: s.turns.length })}</em></button></div>`; }).join('')}</div>`, buttons: [{ label: t('c.close') }],
    mount: el => el.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; const s = S.chat.sessions.find(x => x.id === b.dataset.g); closeOverlays(); openNote(s.scope); selectSession(s.id); S.ed.aiOpen = true; render(); }) });
}
function libPress(id, e) {
  if (R.libSel) { if (R.libSel.has(id)) R.libSel.delete(id); else R.libSel.add(id); render(); return; }
  if (S.platform === 'mac' && (e.metaKey || e.shiftKey)) { startLibSel(id); return; }
  openNote(id);
}
function libContext(id, x, y) {
  const n = S.notes.find(z => z.id === id); if (!n) return;
  if (n.trashed) { startLibSel(id); return; }
  const a = appRect();
  menu({ x: (x - a.left) / R.k, y: (y - a.top) / R.k }, [[
    S.platform === 'mac' ? null : { label: t('library.open_window'), icon: 'window', run: () => rvToast(t('rf.window')) },
    { label: t(isFav(id) ? 'library.sel_unfav' : 'library.sel_fav'), icon: 'star', run: () => { S.favorites = isFav(id) ? S.favorites.filter(f => f !== id) : S.favorites.concat(id); save(); render(); } },
    { label: t('c.rename'), icon: 'pen', run: () => askText(t('editor.rename_title'), n.title, v => { n.title = v; save(); render(); }) },
    { label: t('library.sel_move'), icon: 'folder-input', run: () => moveNotes([id]) },
    { label: t('library.copy_note'), icon: 'copy-plus', run: () => copyNote(n) },
    { label: t('library.save_pdf'), icon: 'file-down', run: () => rvToast(t('rf.no_export')) }].filter(Boolean),
    [{ label: t('library.sel_delete'), icon: 'trash', danger: true, run: () => trashNotes([id]) }]], { width: 250 });
}
function moveNotes(ids) {
  const opts = [['', S.lang === 'ko' ? '폴더 없음' : 'No folder']].concat(S.folders.map(f => [f, f.split('/').join(' › ')]));
  dialog({ title: t('library.sel_move'), body: `<div style="margin-top:8px">${opts.map(o => `<button class="radio" data-f="${esc(o[0])}"><i></i>${esc(o[1])}</button>`).join('')}</div>`, buttons: [{ label: t('c.cancel') }],
    mount: el => el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; ids.forEach(id => { const n = S.notes.find(z => z.id === id); n.folder = b.dataset.f; }); R.libSel = null; closeOverlays(); save(); render(); }) });
}
function trashNotes(ids) { ids.forEach(id => { const n = S.notes.find(z => z.id === id); n.trashed = Date.now(); }); R.libSel = null; save(); render(); toast(t('library.moved_trash', { n: ids.length })); }
function copyNote(n) { const c = clone(n); c.id = uid('n'); c.title = n.title + (S.lang === 'ko' ? ' 사본' : ' copy'); c.modified = Date.now(); S.notes.unshift(c); save(); render(); }
function newNote() {
  const n = { id: uid('n'), title: newNoteTitle(Date.now(), S.lang), kind: 'note', folder: RESERVED.includes(S.lib.shelf) ? '' : S.lib.shelf, modified: Date.now(), pages: [{ slot: 1, src: { tpl: 'lines' }, w: 1000, h: 1294, ink: [], tb: [], img: [] }], bookmarks: [], template: 'lines' };
  S.notes.unshift(n); openNote(n.id);
}
function goBack() {
  if (R.editingTb) commitTextBox(); saveView(); closePM();
  S.screen = 'library'; S.ed.full = false; R.searching = false; R.sel = null; R.range = null; R.listOpen = false; save(); render();
}
function importPreview() { dialog({ title: t('imp.title'), message: t('imp.msg'), buttons: [{ label: t('c.close') }, { label: t('imp.open'), kind: 'primary' }] }); }

const ACT = {
  shelf: el => { S.lib.shelf = el.dataset.k; R.libSel = null; R.libScroll = 0; save(); render(); },
  settings: () => openSettings(),
  'add-folder': () => addFolder(''),
  'not-drawn': () => rvToast(t('rf.not_drawn')),
  'global-chats': () => globalChats(),
  sync: () => { if (S.sync === 'none') openSettings('sync'); else rvToast(t('rf.no_sync')); },
  'show-rail': () => { S.lib.railShown = true; render(); },
  import: el => menu(el, [[{ label: t('library.import_pdf'), sub: t('library.import_pdf_d'), icon: 'file-text', run: () => rvToast(t('rf.native_only')) }, { label: t('library.import_samsung'), sub: t('library.import_samsung_d'), icon: 'file-input', run: () => rvToast(t('rf.native_only')) }]], { width: 330 }),
  'import-pdf': () => rvToast(t('rf.native_only')),
  'sort-menu': el => sortMenu(el), 'view-menu': el => viewMenu(el), 'lib-more': el => libMoreMenu(el),
  'new-note': () => newNote(),
  'empty-trash': () => emptyTrash(),
  'sel-done': () => { R.libSel = null; render(); },
  'sel-all': () => { const list = libNotes(); if (R.libSel.size === list.length) R.libSel = new Set(); else R.libSel = new Set(list.map(n => n.id)); render(); },
  'sel-move': () => moveNotes([...R.libSel]),
  'sel-fav': () => { const ids = [...R.libSel]; const all = ids.every(isFav); S.favorites = all ? S.favorites.filter(f => !ids.includes(f)) : Array.from(new Set(S.favorites.concat(ids))); toast(t(all ? 'library.fav_removed' : 'library.fav_added')); R.libSel = null; save(); render(); },
  'sel-trash': () => trashNotes([...R.libSel]),
  'sel-more': el => { const n = S.notes.find(z => z.id === [...R.libSel][0]); if (!n) return; menu(el, [[
    S.platform === 'mac' ? null : { label: t('library.open_window'), icon: 'window', run: () => rvToast(t('rf.window')) },
    { label: t('c.rename'), icon: 'pen', run: () => askText(t('editor.rename_title'), n.title, v => { n.title = v; R.libSel = null; save(); render(); }) },
    { label: t('library.copy_note'), icon: 'copy-plus', run: () => { R.libSel = null; copyNote(n); } },
    { label: t('library.save_pdf'), icon: 'file-down', run: () => rvToast(t('rf.no_export')) }].filter(Boolean)], { width: 250 }); },
  'sel-restore': () => { const ids = [...R.libSel]; ids.forEach(id => { const n = S.notes.find(z => z.id === id); delete n.trashed; }); R.libSel = null; save(); render(); toast(t('library.restored', { n: ids.length })); },
  'sel-purge': () => { const ids = [...R.libSel]; dialog({ title: t('library.sel_purge'), buttons: [{ label: t('c.cancel') }, { label: t('c.delete'), kind: 'primary', run: () => { S.notes = S.notes.filter(n => !ids.includes(n.id)); R.libSel = null; save(); render(); } }] }); },
  native: () => rvToast(t('rf.native_only')),
  'native-models': () => rvToast(t('rf.no_ai')),
  back: () => goBack(),
  rename: () => askText(t('editor.rename_title'), note().title, v => { note().title = v; save(); render(); }),
  jump: el => pageJump(el),
  bookmark: () => toggleBookmark(),
  record: () => startRec(),
  read: () => { S.ed.read = !S.ed.read; R.sel = null; save(); render(); toast(S.ed.read ? t(note().kind === 'pdf' ? 'editor.read_on_pdf' : 'editor.read_on_note') : t('editor.read_off_toast')); },
  'ai-toggle': () => { S.ed.aiOpen = !S.ed.aiOpen; R.listOpen = false; save(); render(); },
  insert: el => insertMenu(el), more: el => moreMenu(el),
  'full-off': () => { S.ed.full = false; render(); },
  'full-toggle': () => { S.ed.full = !S.ed.full; render(); },
  tool: el => { const tool = el.dataset.tool; if (S.ed.tool === tool && ['pen', 'highlighter', 'eraser', 'lasso'].includes(tool)) toolCard(tool, el); else setTool(tool); },
  undo: () => undo(), redo: () => redo(),
  'pin-pen': () => { const ed = S.ed; ed.pens.push(ed.tool === 'highlighter' ? { hl: true, c: ed.hlColor, s: ed.hlSize } : { b: ed.brush, c: ed.color, s: ed.size }); save(); refreshToolbar(); toast(t('pen.pinned')); },
  'fav-pen': el => { const p = S.ed.pens[+el.dataset.i]; if (p.hl) { S.ed.hlColor = p.c; S.ed.hlSize = p.s; setTool('highlighter'); } else { S.ed.brush = p.b; S.ed.color = p.c; S.ed.size = p.s; setTool('pen'); } save(); refreshToolbar(); },
  color: el => { if (S.ed.tool === 'highlighter') S.ed.hlColor = el.dataset.c; else { S.ed.color = el.dataset.c; if (S.ed.tool !== 'pen') { setTool('pen'); return; } } save(); refreshToolbar(); },
  size: el => { const i = S.ed.quickSizes.indexOf(+el.dataset.s); if (S.ed.tool === 'highlighter') { S.ed.hlSize = HL_SIZES[i] || 3; save(); refreshToolbar(); return; } S.ed.size = +el.dataset.s; if (S.ed.tool !== 'pen') { setTool('pen'); return; } save(); refreshToolbar(); },
  toggle: el => { const k = el.dataset.k; S.ed[k] = !S.ed[k]; if (k === 'lock') { toast(t(S.ed.lock ? 'lock.on' : 'lock.off')); } if (k === 'finger') toast(t(S.ed.finger ? 'finger.on' : 'finger.off')); save(); refreshToolbar(); },
  'toolbar-edit': () => toolbarEditor(),
  'tb-collapse': () => { S.ed.collapsed = true; save(); refreshToolbar(); },
  'tb-expand': () => { S.ed.collapsed = false; save(); refreshToolbar(); },
  'text-exit': () => { setTool(S.ed.before && S.ed.before !== 'text' ? S.ed.before : 'pen'); },
  'text-add': () => { const slot = curSlot(); const pg = pageOf(note(), slot); addTextBox(slot, 80, pg.h * 0.3); },
  'text-size': el => { S.ed.textSize = clamp(S.ed.textSize + +el.dataset.d, 10, 72); styleEditing(b => { b.size = S.ed.textSize; }); save(); refreshToolbar(); },
  'text-bold': () => { S.ed.textBold = !S.ed.textBold; styleEditing(b => { b.bold = S.ed.textBold; }); save(); refreshToolbar(); },
  'text-color': el => { S.ed.textColor = el.dataset.c; styleEditing(b => { b.color = S.ed.textColor; }); save(); refreshToolbar(); },
  'text-align': el => { S.ed.textAlign = el.dataset.a; styleEditing(b => { b.align = S.ed.textAlign; }); save(); refreshToolbar(); },
  'sel-cut': () => copySel(true), 'sel-copy': () => copySel(false), 'sel-delete': () => deleteSel(), paste: () => paste(),
  'sel-style': el => { const palette = ['#252525', '#ff3636', '#1447ff', '#2e7d5b', '#ffc000']; menu(el, [palette.map(c => ({ label: c, icon: 'palette', run: () => { snapshot(); const pg = pageOf(note(), R.sel.slot); pg.ink.filter(s => R.sel.ink.includes(s.id)).forEach(s => { s.c = c; }); refreshPage(R.sel.slot); save(); } }))], { width: 180 }); },
  'sel-find': el => menu(el, [[{ label: t('select.find_note'), icon: 'search', run: () => rvToast(t('rf.native_only')) }, { label: t('select.find_web'), icon: 'globe', run: () => rvToast(t('rf.native_only')) }]], { width: 230 }),
  'sel-more-menu': el => { const ink = !!(R.sel && R.sel.ink.length); menu(el, [
    [{ label: t('select.restyle'), icon: 'palette', disabled: !ink, run: () => ACT['sel-style'](el) }, { label: t('select.to_text'), icon: 'type', disabled: !ink, run: () => rvToast(t('rf.native_only')) }, { label: t('select.ask_ai'), icon: 'sparkles', run: () => { S.ed.aiOpen = true; R.listOpen = false; save(); render(); const ta = $('#ai-input'); if (ta) ta.focus(); } }],
    [{ label: t('select.find_note'), icon: 'search', disabled: !ink, run: () => rvToast(t('rf.native_only')) }, { label: t('select.find_web'), icon: 'globe', disabled: !ink, run: () => rvToast(t('rf.native_only')) }],
    [{ label: t('select.front'), icon: 'to-top', disabled: !ink, run: () => reorderSel(true) }, { label: t('select.back'), icon: 'to-end', disabled: !ink, run: () => reorderSel(false) }, { label: t('select.all_page'), icon: 'square-dashed', run: () => selectAllPage() }]], { width: 250 }); },
  'pick-image': () => pickImage(),
  'range-close': () => { R.range = null; setTool(S.ed.before && S.ed.before !== 'select' ? S.ed.before : 'pen'); },
  'range-explain': () => { S.chat.ctx.range = true; S.ed.aiOpen = true; R.listOpen = false; render(); sendQuestion(t('range.explain_q')); },
  'range-ask': () => { S.chat.ctx.range = true; S.ed.aiOpen = true; R.listOpen = false; render(); const ta = $('#ai-input'); if (ta) ta.focus(); },
  'range-ocr': () => { const r = R.range; ocrDialog(ocrTextIn(r.slot, r), r.slot, r); },
  'range-ink': () => rvToast(t('rf.native_only')),
  'rail-hide': () => { S.ed.railPref[S.platform] = false; save(); render(); },
  'rail-add': el => addPageMenu(el, true),
  'pm-open': () => renderPM(),
  'page-menu': el => pageActions(el, +el.dataset.slot),
  'pm-close': () => closePM(),
  'pm-go': () => { const v = parseInt($('#pm-num').value, 10); const n = note(); if (v >= 1 && v <= n.pages.length) { closePM(); goToSlot(n.pages[v - 1].slot); } else toast(t('jump.range', { t: n.pages.length })); },
  'pm-pick': () => { R.pmPick = true; renderPM(); }, 'pm-pick-off': () => { R.pmPick = false; R.pmPicked = new Set(); renderPM(); },
  'pm-all': () => { const n = note(); if (R.pmPicked.size === n.pages.length) R.pmPicked = new Set(); else R.pmPicked = new Set(n.pages.map(p => p.slot)); renderPM(); },
  'pm-dup': () => { const n = note(); const picked = n.pages.filter(p => R.pmPicked.has(p.slot)); snapshot(); picked.forEach(pg => { const i = posOf(n, pg.slot); const copy = clone(pg); copy.slot = newSlot(n); copy.ink.forEach(s => { s.id = uid('s'); }); n.pages.splice(i + 1, 0, copy); }); R.pmPick = false; R.pmPicked = new Set(); afterPages(null, true); toast(t('pm.duplicated', { n: picked.length })); },
  'pm-del': () => { const n = note(); const ids = [...R.pmPicked]; if (n.kind !== 'note' || ids.length >= n.pages.length) return; snapshot(); n.pages = n.pages.filter(p => !ids.includes(p.slot)); n.bookmarks = n.bookmarks.filter(b => !ids.includes(b)); R.pmPick = false; R.pmPicked = new Set(); afterPages(null, true); notice(t('pm.deleted', { n: ids.length }), t('tool.undo'), () => { undo(); if ($('.pm')) renderPM(); }); },
  'pm-add': el => addPageMenu(el, true),
  'rec-stop': () => stopRec(), 'rec-memo': () => recMemo(),
  'rec-place': () => { R.placeBusy = true; const cap = $('.rec-cap'); if (cap) cap.outerHTML = recCapsuleHTML(); rvToast(t('rf.no_rec')); setTimeout(() => { R.placeBusy = false; const c2 = $('.rec-cap'); if (c2) c2.outerHTML = recCapsuleHTML(); }, 1800); },
  'rec-missed': () => { S.ed.aiOpen = true; R.listOpen = false; render(); sendQuestion(S.lang === 'ko' ? '수업 녹음을 바탕으로 지금 위치와 놓친 내용을 알려 줘.' : 'From the lecture recording, tell me where the lecture is now and what I missed.', { catchUp: true }); },
  'dict-toggle': () => { S.dict = !S.dict; render(); },
  'dict-lang': el => menu(el, [[{ label: '한국어', chosen: S.set.speech === 'ko', run: () => { S.set.speech = 'ko'; save(); render(); } }, { label: 'English', chosen: S.set.speech === 'en', run: () => { S.set.speech = 'en'; save(); render(); } }], [{ label: t('dict.mixed'), chosen: S.set.speech === 'mixed', run: () => { S.set.speech = 'mixed'; save(); render(); } }]], { width: 300 }),
  'zoom-menu': el => { const now = Math.round(S.ed.zoom * 100); menu(el, [[{ label: t('zoom.fit'), chosen: now === 100, run: () => setZoom(1) }].concat([50, 75, 150, 200, 300, 400].map(p => ({ label: p + '%', chosen: now === p, run: () => setZoom(p / 100) }))), [{ label: t('zoom.lock'), checked: S.ed.lock, run: () => { S.ed.lock = !S.ed.lock; toast(t(S.ed.lock ? 'zoom.lock_on' : 'zoom.lock_off')); save(); flashZoom(); refreshToolbar(); } }]], { width: 240 }); },
  'search-close': () => closeSearch(), 'search-clear': () => { R.query = ''; runSearch(); },
  'search-prev': () => stepHit(-1), 'search-next': () => stepHit(1),
  'sess-list': () => { R.listOpen = !R.listOpen; refreshAI(); },
  'sess-new': () => { const s = newSession(note().id); R.listOpen = false; save(); refreshAI(); const ta = $('#ai-input'); if (ta) ta.focus(); return s; },
  'sess-open': el => { selectSession(el.dataset.s); if (el.dataset.t) R.turnFocus = el.dataset.t; refreshAI(); },
  'sess-menu': el => { const s = S.chat.sessions.find(x => x.id === el.dataset.s); menu(el, [[
    { label: t('chat.rename'), icon: 'pen', run: () => askText(t('chat.rename'), sessionTitle(s), v => { s.title = v; save(); refreshAI(); }) },
    { label: t('chat.export') + ' · Markdown', icon: 'file-down', run: () => exportSession(s, 'md') }, { label: t('chat.export') + ' · TXT', icon: 'file-down', run: () => exportSession(s, 'txt') }, { label: t('chat.export') + ' · JSON', icon: 'file-down', run: () => exportSession(s, 'json') },
    { label: t('chat.context_memos'), icon: 'sticky', run: () => memosDialog() }],
    [{ label: t('chat.delete'), icon: 'trash', danger: true, run: () => dialog({ title: t('chat.delete_q'), message: sessionTitle(s), buttons: [{ label: t('c.cancel') }, { label: t('c.delete'), kind: 'primary', run: () => { S.chat.sessions = S.chat.sessions.filter(x => x.id !== s.id); Object.keys(S.chat.cur).forEach(k => { if (S.chat.cur[k] === s.id) delete S.chat.cur[k]; }); if (S.chat.shared === s.id) S.chat.shared = null; save(); refreshAI(); } }] }) }]], { width: 270 }); },
  mode: el => { S.chat.perNote = el.dataset.v === 'note'; if (!S.chat.perNote) S.chat.shared = S.chat.shared || curSession().id; save(); refreshAI(); },
  scope: el => { S.chat.allScope = el.dataset.v === 'all'; save(); refreshAI(); },
  'ai-menu': el => aiMenu(el),
  'ai-flip': () => { S.ed.aiSide = S.ed.aiSide === 'left' ? 'right' : 'left'; save(); const c = $('#canvas'); const st = c ? c.scrollTop : 0; render(); const c2 = $('#canvas'); if (c2) c2.scrollTop = st; },
  'ai-close': () => { S.ed.aiOpen = false; R.listOpen = false; save(); render(); },
  'ai-top': () => { const b = $('#ai-body'); if (b) b.scrollTo({ top: 0, behavior: 'smooth' }); },
  'ai-end': () => { const b = $('#ai-body'); if (b) b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); },
  quick: el => { sendQuestion(PROMPTS[S.lang][el.dataset.k]); },
  ctx: el => { const k = el.dataset.k; S.chat.ctx[k] = !S.chat.ctx[k]; save(); refreshChips(); },
  send: () => { const ta = $('#ai-input'); sendQuestion(ta ? ta.value : ''); },
  stop: () => stopSending(),
  'model-menu': el => modelMenu(el),
  'reply-cancel': () => { S.chat.replyTo = null; refreshAI(); },
  'turn-page': el => { const f = findTurn(el.dataset.t); if (!f) return; const tn = f.tn; if (tn.source !== S.openId) { openNote(tn.source); } requestAnimationFrame(() => { const n = note(); if (pageOf(n, tn.pageSlot)) goToSlot(tn.pageSlot); else toast(t('chat.page_missing')); }); },
  'turn-copy': el => { const f = findTurn(el.dataset.t); try { navigator.clipboard.writeText(f.tn.answer); } catch (e) { /* ignore */ } toast(t('c.copied')); },
  // NoteChatPanel.addMemo: trim the answer, then put it on the page in view or keep it as a conversation memo.
  'turn-memo': el => { const f = findTurn(el.dataset.t); if (!f) return; const plain = f.tn.answer.replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/^\|?\s*:?-{3,}.*$/gm, '').replace(/^(\s*)[-*+]\s+/gm, '$1• ').replace(/\*\*/g, '').trim();
    dialog({ title: t('chat.memo'), width: 520, body: `<p>${t('chat.memo_hint')}</p><textarea class="field" rows="8" style="margin-top:6px">${esc(plain)}</textarea>`, buttons: [{ label: t('c.cancel') },
      { label: t('chat.memo_keep'), kind: 'outline', run: d => { const v = d.querySelector('textarea').value.trim(); if (!v) { toast(t('chat.memo_empty')); return; } S.chat.memos.push({ id: uid('m'), text: v.slice(0, 450), on: false }); save(); toast(t('chat.memo_added')); } },
      { label: t('chat.memo_page'), kind: 'primary', run: d => { const v = d.querySelector('textarea').value.trim(); if (!v) { toast(t('chat.memo_empty')); return; } const n = note(), slot = curSlot(), pg = pageOf(n, slot); snapshot(); pg.tb = pg.tb || []; pg.tb.push({ id: uid('tb'), x: 80, y: 80, w: 380, text: v, size: 18, color: '#202431', align: 'left' }); touch(n); refreshPage(slot); refreshToolbar(); save(); toast(t('toast.saved_box')); } }] }); },
  // NoteChatPanel.againMenu: each connected AI as it is set now, then 모델 바꿔서 다시.
  'turn-again': el => { const f = findTurn(el.dataset.t); if (!f) return; const ready = ['openai', 'chatgpt', 'claude', 'gemini'].filter(providerReady); if (!ready.length) { toast(t('chat.connect')); openSettings('ai'); return; }
    const again = () => sendQuestion(f.tn.question, { revisionOf: f.tn.id, ctx: f.tn.ctx });
    menu(el, [ready.map(p => ({ label: `${providerName(p)}: ${S.chat.model}`, chosen: S.chat.provider === p, run: () => { S.chat.provider = p; again(); } })), [{ label: t('chat.again_other'), icon: 'sparkles', more: true, run: () => modelDialog(again) }]], { width: 280 }); },
  'turn-reply': el => { S.chat.replyTo = el.dataset.t; refreshAI(); const ta = $('#ai-input'); if (ta) ta.focus(); },
  'settings-close': () => { S.screen = S.back === 'editor' && note() ? 'editor' : 'library'; render(); },
  'mac-settings-close': () => { S.macSettings = false; render(); },
  'set-sec': el => { S.set.section = el.dataset.k; save(); render(); },
  'set-radio': el => {
    const name = el.dataset.name, v = el.dataset.v;
    if (name === 'uiLang') { S.set.uiLang = v; S.lang = v === 'system' ? 'ko' : v; }
    else if (name === 'speech') S.set.speech = v; else if (name === 'screen') S.set.screen = v;
    save(); render();
  },
  'set-toggle': el => { const k = el.dataset.k; S.set[k] = !S.set[k]; save(); render(); },
  'set-check': el => { const k = el.dataset.k; S.set[k] = !S.set[k]; if (k === 'allowMobile' && S.sync === 'wifi' && S.set.allowMobile) S.sync = 'auto'; save(); render(); },
  'set-driveonly': el => { S.set.driveOnly = +el.dataset.v; save(); render(); },
  'prov-on': el => { const p = el.dataset.p; const field = $(`[data-key="${p}"]`); if (field && !field.value.trim()) { toast(t('set.key_needed')); field.focus(); return; } S.set.providers[p] = true; $$(`[data-key="${p}"]`).forEach(i => { i.value = ''; }); if (!providerReady(S.chat.provider)) S.chat.provider = p; save(); render(); rvToast(t('rf.no_key')); },
  'prov-off': el => { S.set.providers[el.dataset.p] = false; save(); render(); },
  'sync-off': () => { S.sync = 'none'; save(); render(); }, 'sync-on': () => { S.sync = 'auto'; save(); render(); rvToast(t('rf.no_sync')); },
  'sync-now': () => rvToast(t('rf.no_sync')), webdav: () => { S.set.webdavOpen = !S.set.webdavOpen; render(); },
  'update-check': () => rvToast(t('rf.no_update')),
  gnotice: () => dialog({ title: t('set.translate_notice'), message: S.lang === 'ko' ? '기기 번역은 Google ML Kit 번역을 써요.' : 'On-device translation uses Google ML Kit Translation.', buttons: [{ label: t('c.close') }] })
};
function memosDialog() {
  const memos = S.chat.memos;
  dialog({ title: t('chat.context_memos'), width: 480, body: `<p>${S.lang === 'ko' ? '메모: 체크한 메모만 다음 질문에 넣어요' : 'Memos: only checked memos go with the next question'}</p>${memos.map(m => `<label class="line-row" style="font-size:14px"><input type="checkbox" data-m="${m.id}" ${m.on ? 'checked' : ''}><span style="flex:1">${esc(m.text)}</span></label>`).join('')}`, buttons: [{ label: t('c.done'), kind: 'primary' }],
    mount: el => el.addEventListener('change', e => { const m = memos.find(x => x.id === e.target.dataset.m); if (m) { m.on = e.target.checked; save(); } }) });
}

/* ============================== event wiring ============================== */
function bindEdge() {
  const edge = $('[data-edge]'); if (!edge) return;
  edge.addEventListener('dblclick', () => { S.ed.aiWidth[S.platform] = S.platform === 'mac' ? 380 : 400; save(); render(); });
  edge.addEventListener('pointerdown', e => {
    e.preventDefault(); edge.classList.add('drag'); edge.setPointerCapture(e.pointerId);
    const x0 = e.clientX, w0 = aiWidth(); const left = !!edge.dataset.left; const panel = $('.ai');
    const move = ev => { const dx = (ev.clientX - x0) / R.k; const w = clamp(w0 + (left ? dx : -dx), 300, 900); S.ed.aiWidth[S.platform] = w; panel.style.width = aiWidth() + 'px'; layoutPages(); };
    const up = () => { edge.classList.remove('drag'); edge.removeEventListener('pointermove', move); edge.removeEventListener('pointerup', up); save(); };
    edge.addEventListener('pointermove', move); edge.addEventListener('pointerup', up);
  });
}
function bindFloatDrag(e) {
  const bar = e.target.closest('.tb-float'); const wrap = $('#canvas-wrap'); if (!bar || !wrap) return;
  const wr = wrap.getBoundingClientRect(); e.preventDefault();
  const move = ev => { S.ed.floatX = clamp((ev.clientX - wr.left) / wr.width, 0.1, 0.9); bar.style.left = S.ed.floatX * 100 + '%'; };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); save(); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
function applyCompareMarks() { /* markers are pure CSS on [data-change]; nothing to do but keep hook for re-rendered parts */ }
function flashChange(n) {
  const c = CHANGES.find(x => x.n === n); if (!c) return;
  if (c.go === 'library') { S.screen = 'library'; S.macSettings = false; }
  else if (c.go === 'editor') { if (!note()) { S.openId = 'sig'; } S.screen = 'editor'; S.macSettings = false; S.ed.aiOpen = true; R.listOpen = false; if (S.ed.dock === 'float' && S.ed.collapsed) S.ed.collapsed = false; if (c.n === 4) S.ed.railPref[S.platform] = null; }
  else if (c.go === 'settings') { S.set.section = 'language'; if (S.platform === 'mac') S.macSettings = true; else { S.back = S.screen; S.screen = 'settings'; } }
  else if (c.go === 'mac-settings') { if (S.platform !== 'mac') { S.platform = 'mac'; } S.macSettings = true; }
  render();
  requestAnimationFrame(() => { const el = $(c.sel, $('#device')) || $$('[data-change="' + n + '"]', $('#device'))[0]; if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); } });
}
function wire() {
  $('#rv-tablet').onclick = () => { S.platform = 'tablet'; S.macSettings = false; save(); render(); };
  $('#rv-mac').onclick = () => { S.platform = 'mac'; if (S.screen === 'settings') { S.screen = S.back === 'editor' && note() ? 'editor' : 'library'; S.macSettings = true; } save(); render(); };
  $('#rv-ko').onclick = () => { S.lang = 'ko'; S.set.uiLang = 'ko'; save(); render(); };
  $('#rv-en').onclick = () => { S.lang = 'en'; S.set.uiLang = 'en'; save(); render(); };
  $('#rv-cmp').onclick = () => { S.compare = !S.compare; save(); renderReview(); fit(); };
  $('#rv-reset').onclick = () => { try { localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ } const keep = { platform: S.platform, lang: S.lang, compare: S.compare }; S = Object.assign(freshState(), keep); R.undo = {}; R.redo = {}; R.libSel = null; R.sending = null; render(); rvToast(t('rf.reset_done')); };
  $('#drawer').addEventListener('click', e => {
    const b = e.target.closest('[data-change-go]'); if (b) { flashChange(+b.dataset.changeGo); return; }
    const s = e.target.closest('[data-sync-state]'); if (s) { S.sync = s.dataset.syncState; save(); render(); return; }
    if (e.target.closest('[data-import-preview]')) { if (S.screen !== 'library') { S.screen = 'library'; render(); } importPreview(); }
  });
  const app = $('#app');
  app.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (a && app.contains(a) && !a.disabled) { const fn = ACT[a.dataset.act]; if (fn) { e.preventDefault(); fn(a, e); return; } }
    const card = e.target.closest('[data-note]'); if (card) { if (R.longFired) { R.longFired = false; return; } libPress(card.dataset.note, e); }
  });
  app.addEventListener('mousedown', e => { if (R.editingTb && e.target.closest('.tb, .tb-float')) e.preventDefault(); });
  app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-note]')) { e.preventDefault(); libPress(e.target.dataset.note, e); } });
  app.addEventListener('change', e => { const s = e.target.closest('[data-act="set-select"]'); if (s) { S.set[s.dataset.k] = s.dataset.k === 'idleSeconds' ? +s.value : s.value; save(); } });
  app.addEventListener('contextmenu', e => { const card = e.target.closest('[data-note]'); if (card) { e.preventDefault(); libContext(card.dataset.note, e.clientX, e.clientY); return; } const th = e.target.closest('[data-thumb]'); if (th) { e.preventDefault(); pageActions(th, +th.dataset.thumb); } });
  // touch-and-hold: notes start selection; the toolbar AI button opens the AI tools
  app.addEventListener('pointerdown', e => {
    if (e.target.closest('[data-grip]')) { bindFloatDrag(e); return; }
    const card = e.target.closest('[data-note]'); const ai = e.target.closest('[data-long]');
    if (!card && !ai) return;
    clearTimeout(R.longT); const x0 = e.clientX, y0 = e.clientY;
    R.longT = setTimeout(() => { R.longFired = true; if (card) { if (!R.libSel) startLibSel(card.dataset.note); } else if (ai) aiMenu(ai); setTimeout(() => { R.longFired = false; }, 400); }, 480);
    const cancel = ev => { if (!ev || Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { clearTimeout(R.longT); window.removeEventListener('pointermove', cancel); } };
    window.addEventListener('pointermove', cancel); window.addEventListener('pointerup', () => { clearTimeout(R.longT); window.removeEventListener('pointermove', cancel); }, { once: true });
  }, true);
  app.addEventListener('click', e => { if (R.longFired && e.target.closest('[data-long]')) { e.stopPropagation(); e.preventDefault(); R.longFired = false; } }, true);
  document.addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Escape') { if ($('#ov') && $('#ov').children.length) { closeOverlays(); return; } if (R.editingTb) { commitTextBox(); return; } if (R.searching) { closeSearch(); return; } if (S.macSettings) { S.macSettings = false; render(); return; } if (S.screen === 'editor' && R.listOpen) { R.listOpen = false; refreshAI(); return; } if (S.screen === 'editor') { goBack(); return; } }
    if (typing) return;
    if (S.screen === 'library' && mod && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote(); return; }
    if (S.screen !== 'editor') return;
    const k = e.key.toLowerCase();
    if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && k === 'y') { e.preventDefault(); redo(); }
    else if (mod && k === 'f') { e.preventDefault(); openSearch(); }
    else if (mod && k === 'j') { e.preventDefault(); ACT['ai-toggle'](); }
    else if (mod && k === 'd') { e.preventDefault(); toggleBookmark(); }
    else if (mod && (k === '=' || k === '+')) { e.preventDefault(); setZoom(S.ed.zoom * 1.25); }
    else if (mod && k === '-') { e.preventDefault(); setZoom(S.ed.zoom / 1.25); }
    else if (mod && k === '0') { e.preventDefault(); setZoom(1); }
    else if (mod && k === 'c' && R.sel) { e.preventDefault(); copySel(false); }
    else if (mod && k === 'x' && R.sel) { e.preventDefault(); copySel(true); }
    else if (mod && k === 'v' && R.clip) { e.preventDefault(); paste(); }
    else if ((k === 'backspace' || k === 'delete') && R.sel) { e.preventDefault(); deleteSel(); }
  });
  window.addEventListener('resize', () => { fit(); if (S.screen === 'editor') layoutPages(); });
}
function afterRenderHooks() { bindRailDrag(); }

/* ============================== boot ============================== */
S = load();
if (S.rec) S.rec = null;
const _render = render;
render = function () { _render(); afterRenderHooks(); if (S.rec) tickRec(); };
wire();
render();
})();
