'use strict';

/* ============================================================
   JOGO BONITO WALKING F.C. — Lógica v3
   Hoja de jugadores (SheetDB): id, nombre, posicion, pac, sho,
   pas, dri, def, phy, foto, goles, mvp, partidos
   Hoja de actas (misma API, ?sheet=Partidos): id, jornada,
   fecha, data (JSON)
   ============================================================ */

const DEFAULT_PLAYERS_API = 'https://sheetdb.io/api/v1/bhahe403p8ubp';
const DEFAULT_MATCHES_SHEET = 'Partidos';
const LS = {
  playersApi: 'jb_api_players_v2',
  matchesApi: 'jb_api_matches_v2',
  matchesSheet: 'jb_matches_sheet_v2',
  playersCache: 'jb_players_cache_v2',
  matches: 'jb_matches_v2',
  draft: 'jb_draft_v2',
  selected: 'jb_selected_v2',
  tab: 'jb_tab_v2',
  syncAt: 'jb_sync_at_v2',
  deleted: 'jb_deleted_matches_v2',
  theme: 'jb_theme_v3',
  playerView: 'jb_player_view_v3'
};
const POS_PRESETS = {
  POR: { pac: 48, sho: 32, pas: 58, dri: 45, def: 82, phy: 80 },
  DEF: { pac: 62, sho: 45, pas: 65, dri: 58, def: 84, phy: 78 },
  MED: { pac: 70, sho: 68, pas: 80, dri: 74, def: 62, phy: 70 },
  DEL: { pac: 80, sho: 84, pas: 66, dri: 79, def: 40, phy: 72 }
};
const VALID_POS = ['POR', 'DEF', 'MED', 'DEL'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function lsSet(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* sin espacio */ } }
function lsDel(key) { try { localStorage.removeItem(key); } catch (e) { /* nada */ } }

/* SheetDB permite leer otra pestaña del mismo documento con ?sheet= */
function apiWithSheet(url, sheet) {
  if (!url || !sheet) return '';
  try {
    const u = new URL(url);
    u.searchParams.delete('sheet');
    const qs = u.searchParams.toString();
    const base = u.origin + u.pathname.replace(/\/$/, '') + (qs ? '?' + qs : '');
    return base + (qs ? '&' : '?') + 'sheet=' + encodeURIComponent(sheet);
  } catch (e) {
    const sep = url.includes('?') ? '&' : '?';
    return url.replace(/\/$/, '') + sep + 'sheet=' + encodeURIComponent(sheet);
  }
}
/* Añade /id/<id> antes de la query, para no romper ?sheet= */
function apiIdUrl(url, id) {
  const suffix = '/id/' + encodeURIComponent(id);
  try {
    const u = new URL(url);
    return u.origin + u.pathname.replace(/\/$/, '') + suffix + u.search;
  } catch (e) {
    return url.replace(/\/$/, '') + suffix;
  }
}

const store = {
  get playersApi() { return lsGet(LS.playersApi) || DEFAULT_PLAYERS_API; },
  set playersApi(v) { v ? lsSet(LS.playersApi, v) : lsDel(LS.playersApi); },
  get matchesSheet() {
    const raw = lsGet(LS.matchesSheet);
    return raw === null ? DEFAULT_MATCHES_SHEET : raw.trim();
  },
  set matchesSheet(v) { lsSet(LS.matchesSheet, v || ''); },
  get matchesApi() {
    const override = lsGet(LS.matchesApi);
    if (override) return override;
    return apiWithSheet(store.playersApi, store.matchesSheet);
  },
  set matchesApi(v) { v ? lsSet(LS.matchesApi, v) : lsDel(LS.matchesApi); }
};

const state = {
  players: [],
  matches: [],
  selected: new Set(),
  draft: blankDraft(),
  search: '',
  posFilter: 'ALL',
  playerSort: 'ovr',
  playerView: 'cards',
  rankQuery: '',
  rankSort: { key: 'goles', dir: -1 },
  historyQuery: '',
  historyFilter: 'all',
  editingPlayerId: null,
  photo: '',
  editingMatchId: null,
  editingMatch: null,
  remoteMatchIds: new Set(),
  matchesRemoteOk: null,
  booted: false,
  online: true,
  saving: false,
  remoteWarned: false,
  theme: 'dark'
};

/* ================= FECHAS / IDS / AVATARES ================= */
function todayISO() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}
function fmtDate(iso) {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso + 'T12:00:00');
  if (isNaN(d.getTime())) return iso;
  const s = d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function uid(prefix) {
  return (prefix || 'm') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  const a = (parts[0] || '?').charAt(0);
  const b = parts[1] ? parts[1].charAt(0) : '';
  return (a + b).toUpperCase();
}
function avatarFallback(name) {
  const palettes = [
    ['#22c55e', '#0f766e'], ['#f5c451', '#b45309'], ['#60a5fa', '#1e40af'],
    ['#c084fc', '#6d28d9'], ['#f472b6', '#9d174d'], ['#34d399', '#065f46']
  ];
  const seed = Array.from(String(name || '')).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const pair = palettes[seed % palettes.length];
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="' + pair[0] + '"/><stop offset="1" stop-color="' + pair[1] + '"/>' +
    '</linearGradient></defs><rect width="120" height="120" fill="url(#g)"/>' +
    '<text x="60" y="63" font-family="Arial,Helvetica,sans-serif" font-size="46" font-weight="bold" ' +
    'fill="#07110c" text-anchor="middle" dominant-baseline="middle">' + initials(name) + '</text></svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg).replace(/'/g, '%27');
}
function avatarOf(p) {
  return (p && p.foto && String(p.foto).trim()) ? String(p.foto).trim() : avatarFallback(p ? p.nombre : '');
}
function avatarImg(p, cls, alt) {
  return '<img class="' + cls + '" src="' + esc(avatarOf(p)) + '" alt="' + esc(alt || p.nombre || '') +
    '" loading="lazy" onerror="this.onerror=null;this.src=\'' + avatarFallback(p ? p.nombre : '') + '\'">';
}
function overall(p) {
  const keys = ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
  const sum = keys.reduce((acc, k) => acc + (Number(p[k]) || 60), 0);
  return Math.round(sum / keys.length);
}
function tierClass(ovr) {
  if (ovr >= 82) return 'tier-gold';
  if (ovr >= 74) return 'tier-silver';
  return 'tier-bronze';
}
function safePos(pos) {
  const p = String(pos || 'MED').toUpperCase();
  return VALID_POS.includes(p) ? p : 'MED';
}
function playerById(id) {
  return state.players.find((p) => String(p.id) === String(id));
}

/* ================= TEMA ================= */
function applyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  state.theme = t;
  document.documentElement.dataset.theme = t;
  lsSet(LS.theme, t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === 'dark' ? '#070b08' : '#eef3e8';
  const label = $('#themeLabel');
  if (label) label.textContent = t === 'dark' ? 'Modo claro' : 'Modo oscuro';
}
function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

/* ================= FESTEJO ================= */
function celebrate() {
  const layer = $('#confettiLayer');
  if (!layer) return;
  const colors = ['#d9ff57', '#3ddc84', '#72d5ff', '#ffd25e', '#ff6b6b', '#ffffff'];
  for (let i = 0; i < 36; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = (Math.random() * 0.35).toFixed(2) + 's';
    piece.style.animationDuration = (1.3 + Math.random() * 0.8).toFixed(2) + 's';
    piece.style.transform = 'rotate(' + Math.round(Math.random() * 180) + 'deg)';
    layer.appendChild(piece);
    setTimeout(() => piece.remove(), 2600);
  }
}

/* ================= DESCARGA ================= */
function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
function csvCell(value) {
  const s = String(value == null ? '' : value);
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/* ================= MARCADOR / ESTADÍSTICAS DE ACTAS ================= */
function matchScore(m) {
  const goals = m.goals || {};
  const sum = (team) => (team || []).reduce((acc, p) => acc + (Number(goals[p.id]) || 0), 0);
  return [sum(m.teamA), sum(m.teamB)];
}
function statsMap(m) {
  const map = new Map();
  [m.teamA || [], m.teamB || []].forEach((team) => {
    team.forEach((p) => {
      const id = String(p.id);
      if (!map.has(id)) map.set(id, { goles: 0, mvp: 0, partidos: 0 });
      map.get(id).partidos += 1;
    });
  });
  Object.keys(m.goals || {}).forEach((rawId) => {
    const id = String(rawId);
    if (!map.has(id)) return;
    map.get(id).goles += Number(m.goals[rawId]) || 0;
  });
  if (m.mvpId) {
    const id = String(m.mvpId);
    if (map.has(id)) map.get(id).mvp += 1;
  }
  return map;
}
function diffStats(oldMap, newMap) {
  const ids = new Set([...oldMap.keys(), ...newMap.keys()]);
  const out = new Map();
  ids.forEach((id) => {
    const o = oldMap.get(id) || { goles: 0, mvp: 0, partidos: 0 };
    const n = newMap.get(id) || { goles: 0, mvp: 0, partidos: 0 };
    const d = { goles: n.goles - o.goles, mvp: n.mvp - o.mvp, partidos: n.partidos - o.partidos };
    if (d.goles || d.mvp || d.partidos) out.set(id, d);
  });
  return out;
}
function matchesSorted(desc) {
  const arr = [...state.matches].sort((a, b) => {
    const fa = a.fecha || '';
    const fb = b.fecha || '';
    if (fa !== fb) return fa.localeCompare(fb);
    return Number(a.createdAt || 0) - Number(b.createdAt || 0);
  });
  return desc ? arr.reverse() : arr;
}
function nextJornada() {
  const max = state.matches.reduce((acc, m) => Math.max(acc, Number(m.jornada) || 0), 0);
  return max + 1;
}
function recentMatchesFor(playerId, limit) {
  const id = String(playerId);
  return matchesSorted(false).filter((m) =>
    [...(m.teamA || []), ...(m.teamB || [])].some((p) => String(p.id) === id)
  ).slice(-(limit || 5)).reverse();
}
function formaHTML(playerId) {
  const recent = recentMatchesFor(playerId, 5).reverse();
  if (!recent.length) return '<span class="muted">–</span>';
  const dots = recent.map((m) => {
    const inA = (m.teamA || []).some((p) => String(p.id) === String(playerId));
    const [ga, gb] = matchScore(m);
    const own = inA ? ga : gb;
    const rival = inA ? gb : ga;
    const out = own > rival ? 'V' : own < rival ? 'D' : 'E';
    const goals = Number((m.goals || {})[playerId]) || 0;
    const title = 'J' + (m.jornada || '?') + ' · ' + fmtDate(m.fecha) + ' · ' +
      (out === 'V' ? 'Victoria' : out === 'D' ? 'Derrota' : 'Empate') +
      (goals ? ' · ' + goals + ' gol(es)' : '') + (String(m.mvpId) === String(playerId) ? ' · MVP' : '');
    return '<span class="form-dot ' + out + '" title="' + esc(title) + '">' + out + '</span>';
  }).join('');
  return '<div class="form-dots">' + dots + '</div>';
}
function playerRecord(playerId) {
  const id = String(playerId);
  let v = 0, e = 0, d = 0, gf = 0, gc = 0;
  state.matches.forEach((m) => {
    const inA = (m.teamA || []).some((p) => String(p.id) === id);
    const inB = (m.teamB || []).some((p) => String(p.id) === id);
    if (!inA && !inB) return;
    const [ga, gb] = matchScore(m);
    const own = inA ? ga : gb;
    const rival = inA ? gb : ga;
    gf += own;
    gc += rival;
    if (own > rival) v++;
    else if (own < rival) d++;
    else e++;
  });
  const pj = v + e + d;
  return { v: v, e: e, d: d, gf: gf, gc: gc, pj: pj, winrate: pj ? (v / pj) * 100 : 0 };
}
function clubTotals() {
  let goals = 0;
  let biggest = null;
  let maxGoals = null;
  let appearances = 0;
  state.matches.forEach((m) => {
    const [a, b] = matchScore(m);
    goals += a + b;
    appearances += (m.teamA || []).length + (m.teamB || []).length;
    const diff = Math.abs(a - b);
    if (!biggest || diff > biggest.diff || (diff === biggest.diff && a + b > biggest.total)) {
      biggest = { diff: diff, total: a + b, a: a, b: b, m: m };
    }
    Object.keys(m.goals || {}).forEach((pid) => {
      const g = Number(m.goals[pid]) || 0;
      if (g > 0) {
        const roster = [...(m.teamA || []), ...(m.teamB || [])];
        const entry = roster.find((p) => String(p.id) === String(pid));
        if (entry && (!maxGoals || g > maxGoals.g)) maxGoals = { g: g, name: entry.nombre, m: m };
      }
    });
  });
  return {
    goals: goals,
    avgGoals: state.matches.length ? goals / state.matches.length : 0,
    mvps: state.matches.filter((m) => m.mvpId).length,
    appearances: appearances,
    biggest: biggest,
    maxGoals: maxGoals
  };
}
function topScorers(limit) {
  return [...state.players]
    .filter((p) => Number(p.goles) > 0)
    .sort((a, b) => Number(b.goles) - Number(a.goles) || Number(b.mvp) - Number(a.mvp) || overall(b) - overall(a))
    .slice(0, limit || 3);
}

/* ================= ALMACENAMIENTO ================= */
function blankDraft() {
  return { A: [], B: [], goals: {}, mvpId: null, fecha: todayISO(), jornada: '', notas: '' };
}
function readPlayerCache() {
  try {
    const raw = lsGet(LS.playersCache);
    const arr = raw ? JSON.parse(raw) : null;
    return Array.isArray(arr) ? arr : null;
  } catch (e) { return null; }
}
function writePlayerCache() {
  lsSet(LS.playersCache, JSON.stringify(state.players));
}
function readMatches() {
  try {
    const raw = lsGet(LS.matches);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function persistMatches() {
  lsSet(LS.matches, JSON.stringify(state.matches));
}
function readSelection() {
  try {
    const raw = lsGet(LS.selected);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch (e) { return []; }
}
function persistSelection() {
  lsSet(LS.selected, JSON.stringify([...state.selected]));
}
function readDeletedIds() {
  try {
    const raw = lsGet(LS.deleted);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch (e) { return []; }
}
function markDeletedId(id) {
  const arr = readDeletedIds();
  if (!arr.includes(String(id))) arr.push(String(id));
  lsSet(LS.deleted, JSON.stringify(arr));
}
function readDraft() {
  try {
    const raw = lsGet(LS.draft);
    const d = raw ? JSON.parse(raw) : null;
    if (!d || typeof d !== 'object') return null;
    return {
      A: Array.isArray(d.A) ? d.A.map(String) : [],
      B: Array.isArray(d.B) ? d.B.map(String) : [],
      goals: d.goals && typeof d.goals === 'object' ? d.goals : {},
      mvpId: d.mvpId ? String(d.mvpId) : null,
      fecha: d.fecha || todayISO(),
      jornada: d.jornada == null ? '' : String(d.jornada),
      notas: d.notas || ''
    };
  } catch (e) { return null; }
}
function draftTeams() {
  return {
    A: state.draft.A.map(playerById).filter(Boolean),
    B: state.draft.B.map(playerById).filter(Boolean)
  };
}
function saveDraft() {
  const teams = draftTeams();
  if (!teams.A.length && !teams.B.length) { lsDel(LS.draft); return; }
  lsSet(LS.draft, JSON.stringify(state.draft));
}

/* ================= UI BÁSICA ================= */
function toast(msg, type, ms) {
  const wrap = $('#toasts');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (type || 'info');
  const icon = type === 'success' ? '✅' : type === 'error' ? '⚠️' : 'ℹ️';
  el.innerHTML = '<span class="toast-icon">' + icon + '</span><span>' + esc(msg) + '</span>';
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms || 3800);
}
function setSyncState(stateName, text) {
  const pill = $('#syncPill');
  if (!pill) return;
  pill.dataset.state = stateName;
  const labels = { ok: 'Sincronizado', syncing: 'Sincronizando…', error: 'Sin conexión', local: 'Guardado local' };
  const node = $('#syncText');
  if (node) node.textContent = text || labels[stateName] || '';
}
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
  document.body.classList.add('modal-open');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('open');
  if (!document.querySelector('.modal-overlay.open')) document.body.classList.remove('modal-open');
}
let confirmResolver = null;
function askConfirm(opts) {
  const o = opts || {};
  return new Promise((resolve) => {
    confirmResolver = resolve;
    $('#confirmTitle').textContent = o.title || '¿Confirmar acción?';
    $('#confirmMessage').textContent = o.message || '';
    const ok = $('#confirmOk');
    ok.textContent = o.confirmText || 'Confirmar';
    ok.className = 'btn ' + (o.danger ? 'btn-danger' : 'btn-primary');
    openModal('confirmModal');
  });
}
function resolveConfirm(value) {
  const fn = confirmResolver;
  confirmResolver = null;
  closeModal('confirmModal');
  if (fn) fn(value);
}
async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg || 'Copiado al portapapeles', 'success');
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(okMsg || 'Copiado al portapapeles', 'success'); }
    catch (err) { toast('No se pudo copiar el texto', 'error'); }
    ta.remove();
  }
}

/* ================= API SHEETDB ================= */
function normalizePlayers(data) {
  if (!Array.isArray(data)) return [];
  return data
    .filter((p) => p && p.id && (p.nombre || p.name) && String(p.nombre || p.name).trim() !== '')
    .map((p) => ({
      id: String(p.id),
      nombre: String(p.nombre || p.name).trim(),
      posicion: safePos(p.posicion || p.position),
      pac: Number(p.pac) || 60,
      sho: Number(p.sho) || 65,
      pas: Number(p.pas) || 70,
      dri: Number(p.dri) || 65,
      def: Number(p.def) || 65,
      phy: Number(p.phy) || 70,
      foto: p.foto || '',
      goles: Number(p.goles) || 0,
      mvp: Number(p.mvp) || 0,
      partidos: Number(p.partidos) || 0
    }));
}
function buildPlayerPayload(p) {
  return {
    id: String(p.id),
    nombre: String(p.nombre),
    posicion: safePos(p.posicion),
    pac: Number(p.pac) || 60,
    sho: Number(p.sho) || 65,
    pas: Number(p.pas) || 70,
    dri: Number(p.dri) || 65,
    def: Number(p.def) || 65,
    phy: Number(p.phy) || 70,
    foto: p.foto || '',
    goles: Number(p.goles) || 0,
    mvp: Number(p.mvp) || 0,
    partidos: Number(p.partidos) || 0
  };
}
async function patchPlayer(p) {
  const res = await fetch(apiIdUrl(store.playersApi, p.id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: buildPlayerPayload(p) })
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res;
}
async function postPlayer(p) {
  const res = await fetch(store.playersApi, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [buildPlayerPayload(p)] })
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res;
}
async function deletePlayerRemote(p) {
  const res = await fetch(apiIdUrl(store.playersApi, p.id), { method: 'DELETE' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res;
}

/* ================= CARGA Y SINCRONIZACIÓN ================= */
function showSkeleton() {
  const box = $('#loadingState');
  if (!box) return;
  box.innerHTML = Array.from({ length: 8 }, () => '<div class="skel"></div>').join('');
  box.hidden = false;
}
function hideSkeleton() {
  const box = $('#loadingState');
  if (!box) return;
  box.innerHTML = '';
  box.hidden = true;
}
function finalizeBootstrap() {
  const selected = readSelection().filter((id) => playerById(id));
  state.selected = new Set(selected);
  const savedDraft = readDraft();
  if (savedDraft) state.draft = savedDraft;
  pruneDraft();
  renderAll();
  if (!state.booted) {
    state.booted = true;
    retryAllUnsynced();
    syncMatchesRemote(true);
  }
}
async function fetchPlayers(force) {
  const cached = force ? null : readPlayerCache();
  if (cached && cached.length) {
    state.players = cached;
    hideSkeleton();
    finalizeBootstrap();
    setSyncState('local');
    const last = Number(lsGet(LS.syncAt)) || 0;
    if (Date.now() - last > 10 * 60 * 1000) backgroundSync();
    return;
  }
  showSkeleton();
  const errorBox = $('#loadError');
  if (errorBox) errorBox.hidden = true;
  setSyncState('syncing');
  try {
    const res = await fetch(store.playersApi, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    state.players = normalizePlayers(data);
    lsSet(LS.syncAt, String(Date.now()));
    writePlayerCache();
    hideSkeleton();
    finalizeBootstrap();
    setSyncState('ok');
  } catch (err) {
    console.error('Error cargando plantilla:', err);
    hideSkeleton();
    if (!state.players.length) {
      if (errorBox) errorBox.hidden = false;
      setSyncState('error');
    } else {
      setSyncState('error', 'Sin conexión (caché)');
    }
  }
}
async function backgroundSync() {
  if (state.saving) return;
  setSyncState('syncing');
  try {
    const res = await fetch(store.playersApi, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    state.players = normalizePlayers(data);
    lsSet(LS.syncAt, String(Date.now()));
    writePlayerCache();
    pruneDraft();
    renderAll();
    setSyncState('ok');
  } catch (err) {
    setSyncState('error', 'Sin conexión (caché)');
  }
}

/* ================= PLANTILLA ================= */
function renderAll() {
  renderPlayers();
  renderDash();
  renderMatch();
  renderHistory();
  renderRanking();
}
function positionCounts() {
  const counts = { ALL: state.players.length, POR: 0, DEF: 0, MED: 0, DEL: 0 };
  state.players.forEach((p) => { counts[safePos(p.posicion)]++; });
  return counts;
}
function playerCardHTML(p, crown) {
  const ovr = overall(p);
  const pos = safePos(p.posicion);
  const selected = state.selected.has(p.id);
  return '<article class="player-card ' + tierClass(ovr) + (selected ? ' selected' : '') + '" data-id="' + esc(p.id) + '" aria-pressed="' + selected + '">' +
    '<div class="check-badge" aria-hidden="true">✓</div>' +
    '<button class="card-edit" type="button" data-action="edit" aria-label="Editar ' + esc(p.nombre) + '" title="Editar ficha">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
    '</button>' +
    '<div class="card-top">' +
      '<span class="pos-tag pos-' + pos + '">' + pos + '</span>' +
      '<span class="ovr-badge"><b>' + ovr + '</b><small>MEDIA</small></span>' +
    '</div>' +
    '<div class="avatar">' + avatarImg(p, '', 'Foto de ' + p.nombre) + crown + '</div>' +
    '<h3 class="player-name" title="' + esc(p.nombre) + '">' + esc(p.nombre) + '</h3>' +
    '<div class="fifa-stats">' +
      '<span><em>RIT</em><b>' + p.pac + '</b></span><span><em>TIR</em><b>' + p.sho + '</b></span><span><em>PAS</em><b>' + p.pas + '</b></span>' +
      '<span><em>REG</em><b>' + p.dri + '</b></span><span><em>DEF</em><b>' + p.def + '</b></span><span><em>FÍS</em><b>' + p.phy + '</b></span>' +
    '</div>' +
    '<div class="mini-stats">' +
      '<div><b>' + p.goles + '</b>Goles</div>' +
      '<div><b>' + p.mvp + '</b>MVP</div>' +
      '<div><b>' + p.partidos + '</b>PJ</div>' +
    '</div>' +
  '</article>';
}
function playerRowHTML(p, crown) {
  const ovr = overall(p);
  const pos = safePos(p.posicion);
  const selected = state.selected.has(p.id);
  return '<article class="player-row' + (selected ? ' selected' : '') + '" data-id="' + esc(p.id) + '" aria-pressed="' + selected + '">' +
    '<div class="check-badge" aria-hidden="true">✓</div>' +
    avatarImg(p, 'row-avatar', 'Foto de ' + p.nombre) +
    '<div class="pr-name"><b>' + esc(p.nombre) + crown + '</b><small><span class="pos-tag pos-' + pos + '">' + pos + '</span> Media ' + ovr + '</small></div>' +
    '<div class="pr-metrics">' +
      '<span><b>' + p.goles + '</b>Goles</span>' +
      '<span><b>' + p.mvp + '</b>MVP</span>' +
      '<span><b>' + p.partidos + '</b>PJ</span>' +
    '</div>' +
    '<div class="pr-ovr">' + ovr + '</div>' +
    '<button class="pr-edit" type="button" data-action="edit" aria-label="Editar ' + esc(p.nombre) + '">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
    '</button>' +
  '</article>';
}
function renderPlayers() {
  const grid = $('#playersGrid');
  if (!grid) return;
  const q = state.search.trim().toLowerCase();
  const list = state.players
    .filter((p) => (!q || p.nombre.toLowerCase().includes(q)) &&
      (state.posFilter === 'ALL' || safePos(p.posicion) === state.posFilter))
    .sort((a, b) => {
      if (state.playerSort === 'nombre') return a.nombre.localeCompare(b.nombre);
      if (state.playerSort === 'posicion') return safePos(a.posicion).localeCompare(safePos(b.posicion)) || overall(b) - overall(a);
      if (state.playerSort === 'goles') return Number(b.goles) - Number(a.goles) || overall(b) - overall(a);
      if (state.playerSort === 'mvp') return Number(b.mvp) - Number(a.mvp) || Number(b.goles) - Number(a.goles);
      if (state.playerSort === 'partidos') return Number(b.partidos) - Number(a.partidos) || overall(b) - overall(a);
      return overall(b) - overall(a) || a.nombre.localeCompare(b.nombre);
    });

  let topScorerId = null;
  let maxGoals = 0;
  state.players.forEach((p) => {
    if (Number(p.goles) > maxGoals) { maxGoals = Number(p.goles); topScorerId = p.id; }
  });

  grid.classList.toggle('list-view', state.playerView === 'list');
  grid.innerHTML = list.map((p) => {
    const crown = topScorerId === p.id && maxGoals > 0 ? '<span class="crown" title="Máximo goleador">👑</span>' : '';
    return state.playerView === 'list' ? playerRowHTML(p, crown) : playerCardHTML(p, crown);
  }).join('');

  const counts = positionCounts();
  ['ALL', 'POR', 'DEF', 'MED', 'DEL'].forEach((key) => {
    const el = $('#count' + key);
    if (el) el.textContent = counts[key];
  });
  const sortSel = $('#playerSort');
  if (sortSel) sortSel.value = state.playerSort;
  const total = $('#playerCount');
  if (total) total.textContent = state.players.length;
  $$('#posChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.pos === state.posFilter));
  $$('#viewToggle button').forEach((b) => b.classList.toggle('active', b.dataset.view === state.playerView));
  const empty = $('#playersEmpty');
  const loadError = $('#loadError');
  if (empty) empty.hidden = list.length > 0 || (loadError && !loadError.hidden);
}

/* ================= INICIO ================= */
function scorerRowHTML(p, index) {
  return '<button class="scorer-row" type="button" data-player="' + esc(p.id) + '">' +
    '<span class="scorer-rank">#' + (index + 1) + '</span>' +
    avatarImg(p, '', '') +
    '<span class="scorer-name">' + esc(p.nombre) + '</span>' +
    '<span class="scorer-stat"><b>' + p.goles + '</b>goles</span>' +
  '</button>';
}
function lastMatchHTML(m) {
  const [ga, gb] = matchScore(m);
  const roster = [...(m.teamA || []), ...(m.teamB || [])];
  const mvpEntry = roster.find((p) => String(p.id) === String(m.mvpId));
  const mvpName = m.mvpNombre || (mvpEntry ? mvpEntry.nombre : '');
  return '<div class="last-match">' +
    '<div class="lm-score">' +
      '<div class="lm-team"><span class="team-dot"></span><span>Equipo A</span></div>' +
      '<div class="lm-numbers">' + ga + '<i>:</i>' + gb + '</div>' +
      '<div class="lm-team right"><span>Equipo B</span><span class="team-dot"></span></div>' +
    '</div>' +
    '<div class="lm-meta">' +
      '<span class="jornada-pill">J' + esc(m.jornada || '?') + '</span>' +
      '<span>' + esc(fmtDate(m.fecha)) + '</span>' +
      '<span>' + roster.length + ' jugadores</span>' +
      (mvpName ? '<span class="mvp-chip">MVP · ' + esc(mvpName) + '</span>' : '') +
    '</div>' +
    '<div class="lm-scorers">' +
      '<div class="lm-scorer-block"><h4>Equipo A</h4><div class="scorers">' + scorersHTML(m, m.teamA) + '</div></div>' +
      '<div class="lm-scorer-block"><h4>Equipo B</h4><div class="scorers">' + scorersHTML(m, m.teamB) + '</div></div>' +
    '</div>' +
    (m.notas ? '<p class="hint small">' + esc(m.notas) + '</p>' : '') +
    '<div class="lm-foot">' +
      '<button class="btn btn-outline btn-sm" type="button" data-dash-action="edit" data-id="' + esc(m.id) + '">Editar acta</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" data-dash-action="share" data-id="' + esc(m.id) + '">Compartir</button>' +
    '</div>' +
  '</div>';
}
function recordsHTML() {
  const totals = clubTotals();
  const pichichi = topScorers(1)[0];
  let mvpKing = null;
  state.players.forEach((p) => {
    if (!mvpKing || Number(p.mvp) > Number(mvpKing.mvp)) mvpKing = p;
  });
  if (mvpKing && !Number(mvpKing.mvp)) mvpKing = null;
  let bestOvr = null;
  state.players.forEach((p) => {
    if (!bestOvr || overall(p) > overall(bestOvr)) bestOvr = p;
  });
  const biggest = totals.biggest;
  const cards = [
    { icon: '⚽', label: 'Pichichi', value: pichichi ? pichichi.nombre : '—', detail: pichichi ? pichichi.goles + ' goles' : 'Sin goles todavía' },
    { icon: '⭐', label: 'Rey del MVP', value: mvpKing ? mvpKing.nombre : '—', detail: mvpKing ? mvpKing.mvp + ' MVP' : 'Sin MVPs todavía' },
    { icon: '🔥', label: 'Mayor goleada', value: biggest ? biggest.a + ' – ' + biggest.b : '—', detail: biggest ? 'J' + (biggest.m.jornada || '?') + ' · ' + fmtDate(biggest.m.fecha) : 'Sin actas todavía' },
    { icon: '🎯', label: 'Noche épica', value: totals.maxGoals ? totals.maxGoals.name : '—', detail: totals.maxGoals ? totals.maxGoals.g + ' goles en un acta' : 'Sin actas con goles' },
    { icon: '🥇', label: 'Mejor media', value: bestOvr ? bestOvr.nombre : '—', detail: bestOvr ? 'Media ' + overall(bestOvr) : 'Sin plantilla' }
  ];
  return cards.slice(0, 4).map((c) => '<div class="record-card">' +
    '<div class="record-icon">' + c.icon + '</div>' +
    '<div class="record-label">' + c.label + '</div>' +
    '<div class="record-value">' + esc(c.value) + '</div>' +
    '<div class="record-detail">' + esc(c.detail) + '</div>' +
  '</div>').join('');
}
function renderHome() {
  const totals = clubTotals();
  const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  setText('#dashNextJornada', 'J' + nextJornada());
  setText('#dashNextDate', 'Sin fecha confirmada');
  setText('#dashNextSelected', state.selected.size);
  setText('#dashNextMatches', state.matches.length);

  const stats = $('#dashStats');
  if (stats) {
    stats.innerHTML = [
      { icon: '👥', value: state.players.length, label: 'Veteranos' },
      { icon: '🗓️', value: state.matches.length, label: 'Actas' },
      { icon: '⚽', value: totals.goals, label: 'Goles' },
      { icon: '⭐', value: totals.mvps, label: 'MVPs' }
    ].map((s) => '<div class="stat-card"><span class="stat-icon">' + s.icon + '</span><div><b>' + s.value + '</b><small>' + s.label + '</small></div></div>').join('');
  }

  const last = matchesSorted(true)[0];
  const lastBox = $('#dashLastMatch');
  if (lastBox) {
    lastBox.innerHTML = last
      ? lastMatchHTML(last)
      : '<div class="lm-empty"><h4>El próximo partido empieza aquí</h4><p>Todavía no hay actas. Elige convocados, genera equipos y guarda el primer resultado.</p><button class="btn btn-primary btn-sm" type="button" onclick="switchTab(\'plantilla\')">Preparar el primer partido</button></div>';
  }

  const scorers = topScorers(3);
  const scorersBox = $('#dashTopScorers');
  if (scorersBox) {
    scorersBox.innerHTML = scorers.length
      ? '<div class="scorer-list">' + scorers.map(scorerRowHTML).join('') + '</div>'
      : '<div class="lm-empty"><h4>Aún no hay pichichi</h4><p>El primer gol de la temporada está a tiro. Que no se te escape.</p></div>';
  }

  const records = $('#dashRecords');
  if (records) records.innerHTML = recordsHTML();
}
function updateSelectionUI() {
  const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  setText('#selectedCount', state.selected.size);
  setText('#dockCount', state.selected.size);
  const dock = $('#selectionDock');
  if (dock) dock.hidden = state.selected.size === 0;
  const all = state.players.length > 0 && state.selected.size === state.players.length;
  const btn = $('#btnSelectAll');
  if (btn) btn.textContent = all ? 'Quitar todos' : 'Seleccionar todos';
}
function renderDash() {
  renderHome();
  updateSelectionUI();
}
function togglePlayerSelection(id) {
  const key = String(id);
  if (state.selected.has(key)) state.selected.delete(key);
  else state.selected.add(key);
  persistSelection();
  renderPlayers();
  renderDash();
}
function toggleSelectAll() {
  if (state.selected.size === state.players.length) state.selected.clear();
  else state.players.forEach((p) => state.selected.add(p.id));
  persistSelection();
  renderPlayers();
  renderDash();
}

/* ================= GENERADOR DE EQUIPOS ================= */
function generateBalancedTeams(randomize) {
  const pool = state.players.filter((p) => state.selected.has(p.id));
  if (pool.length < 2) {
    toast('Selecciona al menos 2 convocados para generar equipos', 'error');
    return;
  }
  const best = bestSplit(pool, randomize);
  state.draft = {
    A: best.A.map((p) => String(p.id)),
    B: best.B.map((p) => String(p.id)),
    goals: {},
    mvpId: null,
    fecha: todayISO(),
    jornada: String(nextJornada()),
    notas: ''
  };
  pool.forEach((p) => { state.draft.goals[String(p.id)] = 0; });
  saveDraft();
  renderMatch();
  switchTab('partido');
  toast('Equipos listos: ' + best.A.length + ' vs ' + best.B.length, 'success');
}
function buildCandidate(pool) {
  const sortDesc = (arr) => arr
    .map((p) => ({ p, k: overall(p) + (Math.random() - 0.5) * 7 }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.p);
  const A = [];
  const B = [];
  const first = Math.random() < 0.5 ? A : B;
  sortDesc(pool.filter((p) => safePos(p.posicion) === 'POR')).forEach((p, i) => {
    (i % 2 === 0 ? first : (first === A ? B : A)).push(p);
  });
  const sum = (arr) => arr.reduce((acc, p) => acc + overall(p), 0);
  sortDesc(pool.filter((p) => safePos(p.posicion) !== 'POR')).forEach((p) => {
    if (A.length < B.length) A.push(p);
    else if (B.length < A.length) B.push(p);
    else (sum(A) <= sum(B) ? A : B).push(p);
  });
  return { A, B };
}
function teamScore(t) {
  const sum = (arr) => arr.reduce((acc, p) => acc + overall(p), 0);
  const ovrDiff = Math.abs(sum(t.A) - sum(t.B));
  const countDiff = Math.abs(t.A.length - t.B.length);
  let posPenalty = 0;
  ['POR', 'DEF', 'MED', 'DEL'].forEach((pos) => {
    const ca = t.A.filter((p) => safePos(p.posicion) === pos).length;
    const cb = t.B.filter((p) => safePos(p.posicion) === pos).length;
    posPenalty += Math.max(0, Math.abs(ca - cb) - 1);
  });
  return ovrDiff * 10 + countDiff * 12 + posPenalty * 4;
}
function bestSplit(pool, randomize) {
  let best = null;
  const attempts = randomize ? 260 : 420;
  for (let i = 0; i < attempts; i++) {
    const candidate = buildCandidate(pool);
    const score = teamScore(candidate);
    if (!best || score < best.score) best = Object.assign({}, candidate, { score });
  }
  return best;
}
function pruneDraft() {
  const valid = new Set(state.players.map((p) => String(p.id)));
  state.draft.A = state.draft.A.filter((id) => valid.has(String(id)));
  state.draft.B = state.draft.B.filter((id) => valid.has(String(id)));
  if (state.draft.mvpId && !valid.has(String(state.draft.mvpId))) state.draft.mvpId = null;
  state.selected = new Set([...state.selected].filter((id) => valid.has(String(id))));
}

/* ================= PESTAÑAS ================= */
const TAB_META = {
  inicio: { title: 'Inicio', eyebrow: 'Vestuario' },
  plantilla: { title: 'Plantilla', eyebrow: 'Bolsa de veteranos' },
  partido: { title: 'Partido', eyebrow: 'Acta y equipos' },
  historial: { title: 'Historial', eyebrow: 'Actas del club' },
  ranking: { title: 'Ranking', eyebrow: 'Leyendas del vestuario' }
};
function switchTab(tab) {
  const valid = Object.keys(TAB_META);
  const target = valid.includes(tab) ? tab : 'inicio';
  $$('.section').forEach((s) => s.classList.toggle('active', s.id === 'sec-' + target));
  $$('.tab-btn').forEach((b) => {
    const active = b.dataset.tab === target;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const meta = TAB_META[target];
  const title = $('#pageTitle');
  const eyebrow = $('#pageEyebrow');
  if (title) title.textContent = meta.title;
  if (eyebrow) eyebrow.textContent = meta.eyebrow;
  lsSet(LS.tab, target);
  arcadeOnTabChange(target);
  if (target === 'inicio') renderDash();
  if (target === 'ranking') renderRanking();
  if (target === 'historial') renderHistory();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ================= RENDER DEL PARTIDO ================= */
function setIfIdle(sel, val) {
  const el = $(sel);
  if (!el || document.activeElement === el) return;
  el.value = val == null ? '' : val;
}
function renderTeamRow(p) {
  const id = esc(p.id);
  const key = String(p.id);
  const inA = state.draft.A.includes(key);
  const target = inA ? 'B' : 'A';
  const targetName = 'Equipo ' + target;
  const goals = Number(state.draft.goals[String(p.id)]) || 0;
  const isMvp = String(state.draft.mvpId) === String(p.id);
  const pos = safePos(p.posicion);
  return '<div class="team-row" data-id="' + id + '" draggable="true">' +
    avatarImg(p, 'row-avatar', '') +
    '<div class="row-name"><b>' + esc(p.nombre) + '</b>' +
      '<small><span class="pos-tag pos-' + pos + '">' + pos + '</span> Media ' + overall(p) + '</small>' +
    '</div>' +
    '<div class="row-actions">' +
      '<div class="stepper">' +
        '<button type="button" data-action="goal" data-dir="-1" data-id="' + id + '" aria-label="Quitar gol">−</button>' +
        '<span>⚽ ' + goals + '</span>' +
        '<button type="button" data-action="goal" data-dir="1" data-id="' + id + '" aria-label="Añadir gol">+</button>' +
      '</div>' +
      '<button class="mvp-toggle' + (isMvp ? ' active' : '') + '" type="button" data-action="mvp" data-id="' + id + '" title="Elegir MVP" aria-label="Elegir MVP">⭐</button>' +
      '<button class="move-toggle" type="button" data-action="move" data-id="' + id + '" data-to="' + target + '" title="Mover al ' + targetName + '" aria-label="Mover a ' + esc(p.nombre) + ' al ' + targetName + '">⇄</button>' +
    '</div>' +
  '</div>';
}
function renderMatch() {
  const teams = draftTeams();
  const ids = new Set([...teams.A, ...teams.B].map((p) => String(p.id)));
  Object.keys(state.draft.goals).forEach((id) => {
    if (!ids.has(String(id))) delete state.draft.goals[id];
  });
  const hasTeams = teams.A.length > 0 || teams.B.length > 0;
  const empty = $('#emptyMatch');
  const content = $('#matchContent');
  if (empty) empty.hidden = hasTeams;
  if (content) content.hidden = !hasTeams;
  const saveBtn = $('#btnSaveMatch');
  if (saveBtn) saveBtn.disabled = !hasTeams;
  if (!hasTeams) return;

  setIfIdle('#matchJornada', state.draft.jornada || nextJornada());
  setIfIdle('#matchFecha', state.draft.fecha || todayISO());
  setIfIdle('#matchNotas', state.draft.notas || '');

  const goalsOf = (team) => team.reduce((acc, p) => acc + (Number(state.draft.goals[String(p.id)]) || 0), 0);
  const sumOf = (team) => team.reduce((acc, p) => acc + overall(p), 0);
  const ga = goalsOf(teams.A);
  const gb = goalsOf(teams.B);
  const sa = sumOf(teams.A);
  const sb = sumOf(teams.B);
  const avgA = teams.A.length ? sa / teams.A.length : 0;
  const avgB = teams.B.length ? sb / teams.B.length : 0;
  const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  setText('#scoreA', ga);
  setText('#scoreB', gb);
  setText('#goalsA', ga);
  setText('#goalsB', gb);
  setText('#sumA', teams.A.length ? avgA.toFixed(1) : '–');
  setText('#sumB', teams.B.length ? avgB.toFixed(1) : '–');
  setText('#avgA', 'Media ' + (teams.A.length ? avgA.toFixed(1) : '–'));
  setText('#avgB', 'Media ' + (teams.B.length ? avgB.toFixed(1) : '–'));

  const total = sa + sb || 1;
  const fill = $('#balanceFill');
  if (fill) fill.style.width = Math.round((sa / total) * 100) + '%';
  const diff = Math.abs(avgA - avgB);
  const balanceText = diff < 0.4 ? 'Equilibrio perfecto' : 'Diferencia de ' + diff.toFixed(1) + ' de media';
  setText('#balanceText', teams.A.length && teams.B.length ? balanceText : 'Faltan jugadores en un equipo');

  const listA = $('#listTeamA');
  const listB = $('#listTeamB');
  if (listA) listA.innerHTML = teams.A.map(renderTeamRow).join('');
  if (listB) listB.innerHTML = teams.B.map(renderTeamRow).join('');
}
function changeGoal(id, delta) {
  const key = String(id);
  if (!state.draft.A.includes(key) && !state.draft.B.includes(key)) return;
  const current = Number(state.draft.goals[key]) || 0;
  state.draft.goals[key] = Math.max(0, current + delta);
  saveDraft();
  renderMatch();
}
function toggleMvp(id) {
  const key = String(id);
  state.draft.mvpId = String(state.draft.mvpId) === key ? null : key;
  saveDraft();
  renderMatch();
}
function onMatchClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'goal') changeGoal(btn.dataset.id, Number(btn.dataset.dir));
  else if (btn.dataset.action === 'mvp') toggleMvp(btn.dataset.id);
  else if (btn.dataset.action === 'move') movePlayerTo(btn.dataset.id, btn.dataset.to);
}
function movePlayerTo(id, team) {
  const key = String(id);
  const dest = team === 'A' ? 'A' : team === 'B' ? 'B' : null;
  if (!dest) return;
  const from = state.draft.A.includes(key) ? 'A' : state.draft.B.includes(key) ? 'B' : null;
  if (!from || from === dest) return;
  state.draft.A = state.draft.A.filter((x) => String(x) !== key);
  state.draft.B = state.draft.B.filter((x) => String(x) !== key);
  state.draft[dest].push(key);
  saveDraft();
  renderMatch();
  renderDash();
  const p = playerById(key);
  toast((p ? p.nombre : 'Jugador') + ' pasa al Equipo ' + dest, 'success', 2200);
}

/* ================= GUARDAR ACTA ================= */
async function commitDeltas(deltas, onProgress) {
  const failed = [];
  state.saving = true;
  const entries = [...deltas.entries()].filter(([, d]) => d.goles || d.mvp || d.partidos);
  let i = 0;
  for (const [id, d] of entries) {
    i++;
    if (onProgress) onProgress(i, entries.length);
    const p = playerById(id);
    if (!p) continue;
    const next = Object.assign({}, p, {
      goles: Math.max(0, Number(p.goles) + Number(d.goles || 0)),
      mvp: Math.max(0, Number(p.mvp) + Number(d.mvp || 0)),
      partidos: Math.max(0, Number(p.partidos) + Number(d.partidos || 0))
    });
    try {
      await patchPlayer(next);
      Object.assign(p, next);
    } catch (err) {
      console.warn('No se pudo actualizar a ' + p.nombre, err);
      failed.push({ id: String(id), goles: Number(d.goles || 0), mvp: Number(d.mvp || 0), partidos: Number(d.partidos || 0) });
    }
  }
  state.saving = false;
  writePlayerCache();
  renderPlayers();
  renderDash();
  renderRanking();
  return failed;
}
async function saveNewMatch() {
  const teams = draftTeams();
  if (!teams.A.length && !teams.B.length) {
    toast('Primero genera los equipos', 'error');
    return;
  }
  const fecha = ($('#matchFecha').value || todayISO());
  const notas = ($('#matchNotas').value || '').trim();
  const jornada = Number($('#matchJornada').value) || nextJornada();
  const [ga, gb] = matchScore({
    teamA: teams.A.map((p) => ({ id: p.id })),
    teamB: teams.B.map((p) => ({ id: p.id })),
    goals: state.draft.goals
  });
  const ok = await askConfirm({
    title: 'Guardar acta · Jornada ' + jornada,
    message: 'Resultado: Equipo A ' + ga + ' – ' + gb + ' Equipo B. Se sumarán los goles, el MVP y un partido jugado a cada convocado.',
    confirmText: 'Guardar acta'
  });
  if (!ok) return;

  const btn = $('#btnSaveMatch');
  const original = btn.textContent;
  btn.disabled = true;
  const deltas = new Map();
  [...teams.A, ...teams.B].forEach((p) => {
    const id = String(p.id);
    deltas.set(id, {
      goles: Number(state.draft.goals[id]) || 0,
      mvp: String(state.draft.mvpId) === id ? 1 : 0,
      partidos: 1
    });
  });
  try {
    const failed = await commitDeltas(deltas, (i, total) => { btn.textContent = 'Guardando ' + i + '/' + total + '…'; });
    const mvp = state.draft.mvpId ? playerById(state.draft.mvpId) : null;
    const goals = {};
    [...teams.A, ...teams.B].forEach((p) => { goals[String(p.id)] = Number(state.draft.goals[String(p.id)]) || 0; });
    const record = {
      id: uid('m'),
      jornada: jornada,
      fecha: fecha,
      notas: notas,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      teamA: teams.A.map((p) => ({ id: String(p.id), nombre: p.nombre })),
      teamB: teams.B.map((p) => ({ id: String(p.id), nombre: p.nombre })),
      goals: goals,
      mvpId: state.draft.mvpId || null,
      mvpNombre: mvp ? mvp.nombre : '',
      unsynced: failed
    };
    state.matches.push(record);
    persistMatches();
    pushMatchRemote(record);
    state.draft = blankDraft();
    lsDel(LS.draft);
    renderAll();
    switchTab('historial');
    if (failed.length) {
      toast('Acta guardada, pero ' + failed.length + ' jugador(es) no se sincronizaron. Reintenta desde el historial.', 'error', 6500);
    } else {
      toast('¡Acta guardada! J' + jornada + ' · ' + ga + '–' + gb, 'success');
      celebrate();
    }
  } catch (err) {
    console.error(err);
    toast('No se pudo guardar el acta. Revisa tu conexión.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}
function copyTeamsToClipboard() {
  const teams = draftTeams();
  if (!teams.A.length && !teams.B.length) {
    toast('Primero genera los equipos', 'error');
    return;
  }
  const avg = (team) => team.length ? (team.reduce((a, p) => a + overall(p), 0) / team.length).toFixed(1) : '–';
  let text = '⚽ *JOGO BONITO WALKING F.C.* ⚽\n*Convocatoria*\n\n';
  text += '🔴 *EQUIPO A* (media ' + avg(teams.A) + ')\n';
  teams.A.forEach((p) => { text += '• [' + safePos(p.posicion) + '] ' + p.nombre + ' (' + overall(p) + ')\n'; });
  text += '\n🔵 *EQUIPO B* (media ' + avg(teams.B) + ')\n';
  teams.B.forEach((p) => { text += '• [' + safePos(p.posicion) + '] ' + p.nombre + ' (' + overall(p) + ')\n'; });
  text += '\n📅 ' + fmtDate(state.draft.fecha) + ' · Jornada ' + (state.draft.jornada || nextJornada());
  if (state.draft.notas) text += '\n📝 ' + state.draft.notas;
  copyText(text, 'Convocatoria copiada para WhatsApp');
}

/* ================= HISTORIAL ================= */
function statCard(value, label) {
  return '<div class="stat-card"><b>' + esc(value) + '</b><small>' + esc(label) + '</small></div>';
}
function scorersHTML(m, team) {
  const arr = (team || [])
    .map((p) => ({ p: p, g: Number((m.goals || {})[p.id]) || 0 }))
    .filter((x) => x.g > 0)
    .sort((a, b) => b.g - a.g);
  if (!arr.length) return '<span class="muted">Sin goles</span>';
  return arr.map((x) => '<span class="scorer">' + esc(x.p.nombre) + '<b>×' + x.g + '</b></span>').join('');
}
function matchCardHTML(m) {
  const [ga, gb] = matchScore(m);
  const roster = [...(m.teamA || []), ...(m.teamB || [])];
  const mvpEntry = roster.find((p) => String(p.id) === String(m.mvpId));
  const mvpName = m.mvpNombre || (mvpEntry ? mvpEntry.nombre : '');
  const pending = Array.isArray(m.unsynced) ? m.unsynced.length : 0;
  return '<article class="match-card" data-id="' + esc(m.id) + '">' +
    '<div class="match-card-head">' +
      '<span class="jornada-pill">J' + esc(m.jornada || '?') + '</span>' +
      '<span class="match-date">' + esc(fmtDate(m.fecha)) + '</span>' +
      '<span class="match-score">A ' + ga + ' · ' + gb + ' B</span>' +
      '<div class="match-actions">' +
        '<button class="table-action" type="button" data-action="share-match" data-id="' + esc(m.id) + '" title="Copiar para WhatsApp">📲</button>' +
        '<button class="table-action" type="button" data-action="edit-match" data-id="' + esc(m.id) + '">✏️ Editar</button>' +
        '<button class="table-action" type="button" data-action="delete-match" data-id="' + esc(m.id) + '" title="Eliminar acta">🗑️</button>' +
      '</div>' +
    '</div>' +
    '<div class="match-teams">' +
      '<div class="match-team"><h4>Equipo A</h4><div class="scorers">' + scorersHTML(m, m.teamA) + '</div></div>' +
      '<div class="match-team"><h4>Equipo B</h4><div class="scorers">' + scorersHTML(m, m.teamB) + '</div></div>' +
    '</div>' +
    '<div class="match-footer">' +
      (mvpName ? '<span class="mvp-chip">⭐ MVP · ' + esc(mvpName) + '</span>' : '') +
      (m.notas ? '<span class="match-notes" title="' + esc(m.notas) + '">📝 ' + esc(m.notas) + '</span>' : '') +
      '<span style="margin-left:auto">' + roster.length + ' jugadores</span>' +
    '</div>' +
    (pending ? '<div class="match-warning">⚠ ' + pending + ' registro(s) pendientes de sincronizar' +
      '<button class="table-action" type="button" data-action="retry-match" data-id="' + esc(m.id) + '">Reintentar</button></div>' : '') +
  '</article>';
}
function renderHistory() {
  const list = $('#historyList');
  if (!list) return;
  const sorted = matchesSorted(true);
  let totalGoals = 0;
  state.matches.forEach((m) => {
    const [a, b] = matchScore(m);
    totalGoals += a + b;
  });
  const mvps = state.matches.filter((m) => m.mvpId).length;
  const stats = $('#historyStats');
  if (stats) {
    stats.innerHTML = [
      statCard(state.matches.length, 'Actas'),
      statCard(totalGoals, 'Goles'),
      statCard(mvps, 'MVPs'),
      statCard(state.matches.length ? (totalGoals / state.matches.length).toFixed(1) : '–', 'Goles por acta')
    ].join('');
  }

  const q = state.historyQuery.trim().toLowerCase();
  const filtered = sorted.filter((m) => {
    const roster = [...(m.teamA || []), ...(m.teamB || [])];
    const haystack = [
      'j' + (m.jornada || ''),
      String(m.jornada || ''),
      m.fecha || '',
      fmtDate(m.fecha),
      m.notas || '',
      m.mvpNombre || '',
      ...roster.map((p) => p.nombre || '')
    ].join(' ').toLowerCase();
    if (q && !haystack.includes(q)) return false;
    if (state.historyFilter === 'mvp' && !m.mvpId) return false;
    if (state.historyFilter === 'notes' && !String(m.notas || '').trim()) return false;
    if (state.historyFilter === 'pending' && !(Array.isArray(m.unsynced) && m.unsynced.length)) return false;
    return true;
  });

  const empty = $('#historyEmpty');
  if (empty) empty.hidden = sorted.length > 0;
  const noResults = $('#historyNoResults');
  if (noResults) noResults.hidden = !(sorted.length > 0 && filtered.length === 0);
  const count = $('#historyCount');
  if (count) count.textContent = sorted.length
    ? filtered.length + ' de ' + sorted.length + ' acta' + (sorted.length === 1 ? '' : 's')
    : '';
  list.innerHTML = filtered.map(matchCardHTML).join('');
  $$('#historyFilters .chip').forEach((c) => c.classList.toggle('active', c.dataset.historyFilter === state.historyFilter));

  const hint = $('#historyStorageHint');
  if (hint) {
    if (store.matchesApi) {
      const sheet = esc(store.matchesSheet || 'Partidos');
      hint.innerHTML = state.matchesRemoteOk === false
        ? '⚠️ No se pudo sincronizar con la pestaña <b>«' + sheet + '»</b>. Revisa que exista y tenga las cabeceras <code>id, jornada, fecha, data</code>. ' +
          '<button class="table-action" type="button" onclick="openSettings()">Ajustes</button>'
        : state.matchesRemoteOk === null
          ? '⏳ Conectando con la pestaña <b>«' + sheet + '»</b>…'
          : '☁️ Historial sincronizado con la pestaña <b>«' + sheet + '»</b> de tu Google Sheets.';
    } else {
      hint.innerHTML = '💾 Historial guardado solo en este dispositivo. ' +
        '<button class="table-action" type="button" onclick="openSettings()">Activar sincronización</button>';
    }
  }
}
function shareMatch(id) {
  const m = state.matches.find((x) => String(x.id) === String(id));
  if (!m) return;
  const [ga, gb] = matchScore(m);
  let text = '⚽ *JOGO BONITO WALKING F.C.* ⚽\n*Jornada ' + (m.jornada || '?') + ' · ' + fmtDate(m.fecha) + '*\n\n';
  text += '🔴 Equipo A ' + ga + ' – ' + gb + ' Equipo B 🔵\n\n';
  const line = (team) => (team || []).map((p) => {
    const g = Number((m.goals || {})[p.id]) || 0;
    const mvp = String(m.mvpId) === String(p.id) ? ' ⭐' : '';
    return '• ' + p.nombre + (g ? ' ⚽' + g : '') + mvp;
  }).join('\n');
  text += '*Equipo A*\n' + line(m.teamA) + '\n\n*Equipo B*\n' + line(m.teamB) + '\n';
  if (m.notas) text += '\n📝 ' + m.notas;
  copyText(text, 'Acta copiada para WhatsApp');
}
async function onHistoryClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;
  if (action === 'edit-match') openMatchEditor(id);
  else if (action === 'delete-match') deleteMatch(id);
  else if (action === 'share-match') shareMatch(id);
  else if (action === 'retry-match') retryMatchUnsynced(id, false);
}

/* ================= SINCRONIZACIÓN DE ACTAS ================= */
function warnRemoteOnce() {
  if (state.remoteWarned) return;
  state.remoteWarned = true;
  state.matchesRemoteOk = false;
  renderHistory();
  const where = store.matchesSheet ? 'la pestaña «' + store.matchesSheet + '»' : 'la hoja de actas';
  toast('El acta se guardó en este dispositivo, pero no se pudo escribir en ' + where + '. Revisa el nombre de la pestaña y las cabeceras (id, jornada, fecha, data).', 'error', 8000);
}
async function pushMatchRemote(m) {
  const url = store.matchesApi;
  if (!url) return false;
  if (readDeletedIds().includes(String(m.id))) return false;
  const row = {
    id: String(m.id),
    jornada: String(m.jornada || ''),
    fecha: String(m.fecha || ''),
    data: JSON.stringify(m)
  };
  try {
    if (state.remoteMatchIds.has(String(m.id))) {
      const res = await fetch(apiIdUrl(url, m.id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: row })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
    } else {
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: [row] })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      state.remoteMatchIds.add(String(m.id));
    }
    state.remoteWarned = false;
    return true;
  } catch (err) {
    console.warn('No se pudo subir el acta a la nube', err);
    warnRemoteOnce();
    return false;
  }
}
async function deleteMatchRemote(id) {
  const url = store.matchesApi;
  if (!url) return;
  try {
    await fetch(apiIdUrl(url, id), { method: 'DELETE' });
    state.remoteMatchIds.delete(String(id));
  } catch (err) {
    console.warn('No se pudo borrar el acta remota', err);
  }
}
async function syncMatchesRemote(silent) {
  const url = store.matchesApi;
  if (!url) {
    state.matchesRemoteOk = null;
    if (!silent) toast('Configura la pestaña de actas en ⚙ Ajustes', 'error');
    return;
  }
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('Respuesta inesperada');
    state.matchesRemoteOk = true;
    state.remoteMatchIds = new Set();
    const deleted = new Set(readDeletedIds());
    const merged = new Map(state.matches.map((m) => [String(m.id), m]));
    rows.forEach((r) => {
      const id = String(r.id || '');
      if (!id) return;
      state.remoteMatchIds.add(id);
      if (deleted.has(id)) { deleteMatchRemote(id); return; }
      let parsed = null;
      if (r.data) { try { parsed = JSON.parse(r.data); } catch (err) { parsed = null; } }
      if (!parsed || typeof parsed !== 'object') return;
      parsed.id = String(parsed.id || id);
      const local = merged.get(String(parsed.id));
      if (!local || Number(parsed.updatedAt || 0) >= Number(local.updatedAt || 0)) {
        merged.set(String(parsed.id), parsed);
      }
    });
    deleted.forEach((id) => merged.delete(id));
    state.matches = [...merged.values()].filter((m) => !deleted.has(String(m.id)));
    persistMatches();
    for (const m of state.matches) {
      if (!state.remoteMatchIds.has(String(m.id))) await pushMatchRemote(m);
    }
    renderHistory();
    renderDash();
    renderRanking();
    renderMatch();
    if (!silent) toast('Historial sincronizado', 'success');
  } catch (err) {
    console.warn('No se pudo sincronizar el historial', err);
    state.matchesRemoteOk = false;
    renderHistory();
    if (!silent) {
      const where = store.matchesSheet ? 'la pestaña «' + store.matchesSheet + '»' : 'la hoja de actas';
      toast('No se pudo leer ' + where + '. Revisa que exista y tenga las cabeceras id, jornada, fecha, data.', 'error', 8000);
    }
  }
}
async function probeMatchesApi() {
  const url = store.matchesApi;
  if (!url) return { ok: false, reason: 'sin hoja configurada' };
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return { ok: false, reason: 'HTTP ' + res.status };
    const rows = await res.json();
    if (!Array.isArray(rows)) return { ok: false, reason: 'respuesta inesperada' };
    return { ok: true, rows: rows.length };
  } catch (err) {
    return { ok: false, reason: 'sin conexión' };
  }
}
async function retryMatchUnsynced(id, silent) {
  const m = state.matches.find((x) => String(x.id) === String(id));
  if (!m || !Array.isArray(m.unsynced) || !m.unsynced.length) return;
  const remaining = [];
  for (const d of m.unsynced) {
    const p = playerById(d.id);
    if (!p) continue;
    const next = Object.assign({}, p, {
      goles: Math.max(0, Number(p.goles) + Number(d.goles || 0)),
      mvp: Math.max(0, Number(p.mvp) + Number(d.mvp || 0)),
      partidos: Math.max(0, Number(p.partidos) + Number(d.partidos || 0))
    });
    try {
      await patchPlayer(next);
      Object.assign(p, next);
    } catch (err) {
      remaining.push(d);
    }
  }
  m.unsynced = remaining;
  persistMatches();
  writePlayerCache();
  renderAll();
  if (!silent) {
    toast(remaining.length ? 'Siguen quedando datos pendientes' : 'Sincronización completada', remaining.length ? 'error' : 'success');
  }
}
async function retryAllUnsynced() {
  const ids = state.matches
    .filter((m) => Array.isArray(m.unsynced) && m.unsynced.length)
    .map((m) => m.id);
  for (const id of ids) {
    try { await retryMatchUnsynced(id, true); } catch (err) { /* siguiente */ }
  }
}

/* ================= EDITOR DE ACTA ================= */
async function openMatchEditor(id) {
  let m = state.matches.find((x) => String(x.id) === String(id));
  if (!m) return;
  if (Array.isArray(m.unsynced) && m.unsynced.length) {
    await retryMatchUnsynced(m.id, true);
    m = state.matches.find((x) => String(x.id) === String(id));
    if (!m) return;
    if (Array.isArray(m.unsynced) && m.unsynced.length) {
      toast('Primero sincroniza los datos pendientes de esta acta', 'error');
      return;
    }
  }
  state.editingMatchId = String(id);
  state.editingMatch = JSON.parse(JSON.stringify(m));
  const em = state.editingMatch;
  if (!Array.isArray(em.teamA)) em.teamA = [];
  if (!Array.isArray(em.teamB)) em.teamB = [];
  if (!em.goals || typeof em.goals !== 'object') em.goals = {};
  $('#editJornada').value = em.jornada || nextJornada();
  $('#editFecha').value = em.fecha || todayISO();
  $('#editNotas').value = em.notas || '';
  renderMatchEditor();
  openModal('matchModal');
}
function editRowHTML(p) {
  const id = esc(p.id);
  const goals = Number((state.editingMatch.goals || {})[p.id]) || 0;
  const current = playerById(p.id);
  return '<div class="edit-row">' +
    '<div class="edit-name">' + esc(p.nombre) +
      '<small>' + (current ? safePos(current.posicion) + ' · Media ' + overall(current) : 'Fuera de plantilla') + '</small>' +
    '</div>' +
    '<div class="stepper">' +
      '<button type="button" data-action="egoal" data-dir="-1" data-id="' + id + '" aria-label="Quitar gol">−</button>' +
      '<span>⚽ ' + goals + '</span>' +
      '<button type="button" data-action="egoal" data-dir="1" data-id="' + id + '" aria-label="Añadir gol">+</button>' +
    '</div>' +
    '<button class="table-action" type="button" data-action="eremove" data-id="' + id + '" title="Quitar del acta">✕</button>' +
  '</div>';
}
function renderMatchEditor() {
  const m = state.editingMatch;
  if (!m) return;
  const roster = [...(m.teamA || []), ...(m.teamB || [])];
  const [ga, gb] = matchScore(m);
  $('#editScoreA').textContent = ga;
  $('#editScoreB').textContent = gb;
  $('#editListA').innerHTML = (m.teamA || []).map(editRowHTML).join('') || '<p class="hint small">Sin jugadores</p>';
  $('#editListB').innerHTML = (m.teamB || []).map(editRowHTML).join('') || '<p class="hint small">Sin jugadores</p>';

  const mvpSelect = $('#editMvp');
  mvpSelect.innerHTML = '<option value="">Sin MVP</option>' + roster
    .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + '</option>').join('');
  mvpSelect.value = m.mvpId && roster.some((p) => String(p.id) === String(m.mvpId)) ? String(m.mvpId) : '';

  const inRoster = new Set(roster.map((p) => String(p.id)));
  const available = state.players.filter((p) => !inRoster.has(String(p.id)));
  const addSelect = $('#editAddPlayer');
  addSelect.innerHTML = available.length
    ? available.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + ' · ' + safePos(p.posicion) + '</option>').join('')
    : '<option value="">No quedan jugadores</option>';
  addSelect.disabled = !available.length;
  $('#btnAddA').disabled = !available.length;
  $('#btnAddB').disabled = !available.length;
}
function removeFromEditor(id) {
  const m = state.editingMatch;
  if (!m) return;
  m.teamA = (m.teamA || []).filter((p) => String(p.id) !== String(id));
  m.teamB = (m.teamB || []).filter((p) => String(p.id) !== String(id));
  delete m.goals[String(id)];
  if (String(m.mvpId) === String(id)) m.mvpId = null;
  renderMatchEditor();
}
function addToEditor(teamKey) {
  const m = state.editingMatch;
  if (!m) return;
  const id = $('#editAddPlayer').value;
  if (!id) { toast('No hay jugadores disponibles', 'error'); return; }
  const p = playerById(id);
  if (!p) return;
  const inRoster = [...(m.teamA || []), ...(m.teamB || [])].some((x) => String(x.id) === String(id));
  if (inRoster) return;
  m[teamKey].push({ id: String(p.id), nombre: p.nombre });
  m.goals[String(p.id)] = 0;
  renderMatchEditor();
}
async function saveMatchEdits() {
  const m = state.editingMatch;
  if (!m) return;
  const original = state.matches.find((x) => String(x.id) === String(m.id));
  if (!original) return;
  m.fecha = $('#editFecha').value || todayISO();
  m.jornada = Number($('#editJornada').value) || Number(original.jornada) || 1;
  m.notas = ($('#editNotas').value || '').trim();
  m.mvpId = $('#editMvp').value || null;
  [...m.teamA, ...m.teamB].forEach((p) => {
    const current = playerById(p.id);
    if (current) p.nombre = current.nombre;
  });
  const mvpEntry = [...m.teamA, ...m.teamB].find((p) => String(p.id) === String(m.mvpId));
  m.mvpId = mvpEntry ? String(mvpEntry.id) : null;
  m.mvpNombre = mvpEntry ? mvpEntry.nombre : '';

  const deltas = diffStats(statsMap(original), statsMap(m));
  const btn = $('#btnSaveEdits');
  const label = btn.textContent;
  btn.disabled = true;
  try {
    const failed = await commitDeltas(deltas, (i, total) => { btn.textContent = 'Guardando ' + i + '/' + total + '…'; });
    m.updatedAt = Date.now();
    m.unsynced = failed;
    const index = state.matches.findIndex((x) => String(x.id) === String(m.id));
    if (index >= 0) state.matches[index] = m;
    persistMatches();
    pushMatchRemote(m);
    state.editingMatch = null;
    state.editingMatchId = null;
    closeModal('matchModal');
    renderAll();
    if (failed.length) toast('Cambios guardados con ' + failed.length + ' pendiente(s)', 'error', 6500);
    else toast('Acta actualizada y estadísticas recalculadas', 'success');
  } catch (err) {
    console.error(err);
    toast('No se pudieron guardar los cambios', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}
function onEditorListClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn || !state.editingMatch) return;
  const id = String(btn.dataset.id);
  if (btn.dataset.action === 'egoal') {
    const next = Math.max(0, (Number(state.editingMatch.goals[id]) || 0) + Number(btn.dataset.dir));
    state.editingMatch.goals[id] = next;
    renderMatchEditor();
  } else if (btn.dataset.action === 'eremove') {
    removeFromEditor(id);
  }
}
async function deleteMatch(id) {
  const m = state.matches.find((x) => String(x.id) === String(id));
  if (!m) return;
  if (Array.isArray(m.unsynced) && m.unsynced.length) {
    await retryMatchUnsynced(m.id, true);
    if (Array.isArray(m.unsynced) && m.unsynced.length) {
      toast('No se puede eliminar: hay datos pendientes de sincronizar', 'error');
      return;
    }
  }
  const [ga, gb] = matchScore(m);
  const ok = await askConfirm({
    title: 'Eliminar acta · Jornada ' + (m.jornada || '?'),
    message: 'Se borrará el partido del ' + fmtDate(m.fecha) + ' (A ' + ga + ' – ' + gb + ' B) y se restarán sus goles, MVPs y partidos jugados.',
    confirmText: 'Eliminar acta',
    danger: true
  });
  if (!ok) return;
  const map = statsMap(m);
  const deltas = new Map();
  map.forEach((v, pid) => deltas.set(pid, { goles: -v.goles, mvp: -v.mvp, partidos: -v.partidos }));
  try {
    await commitDeltas(deltas);
    state.matches = state.matches.filter((x) => String(x.id) !== String(id));
    persistMatches();
    markDeletedId(id);
    deleteMatchRemote(id);
    renderAll();
    toast('Acta eliminada', 'success');
  } catch (err) {
    console.error(err);
    toast('No se pudo eliminar el acta', 'error');
  }
}

/* ================= RANKING ================= */
function sortValue(p, key) {
  switch (key) {
    case 'nombre': return p.nombre.toLowerCase();
    case 'posicion': return safePos(p.posicion);
    case 'ovr': return overall(p);
    case 'goles': return Number(p.goles) || 0;
    case 'mvp': return Number(p.mvp) || 0;
    case 'partidos': return Number(p.partidos) || 0;
    case 'victorias': return playerRecord(p.id).v;
    case 'winrate': return playerRecord(p.id).winrate;
    case 'ratio': return Number(p.partidos) ? (Number(p.goles) || 0) / Number(p.partidos) : 0;
    default: return 0;
  }
}
function renderRanking() {
  const podium = $('#podium');
  if (!podium) return;
  const byGoals = [...state.players].sort((a, b) =>
    (Number(b.goles) || 0) - (Number(a.goles) || 0) ||
    (Number(b.mvp) || 0) - (Number(a.mvp) || 0) ||
    overall(b) - overall(a)
  ).slice(0, 3);
  podium.innerHTML = byGoals.length
    ? byGoals.map((p, i) => {
      const medals = ['🥇', '🥈', '🥉'];
      const rec = playerRecord(p.id);
      return '<button class="podium-card p' + (i + 1) + '" type="button" data-player="' + esc(p.id) + '" data-place="' + (i + 1) + '">' +
        '<span class="medal">' + medals[i] + '</span>' +
        avatarImg(p, 'podium-avatar', '') +
        '<span class="podium-name">' + esc(p.nombre) + '</span>' +
        '<span class="podium-goals"><b>' + p.goles + '</b> goles · ' + rec.v + ' V</span>' +
      '</button>';
    }).join('')
    : '<div class="stat-card" style="grid-column:1/-1"><b>–</b><small>Sin datos todavía</small></div>';

  let totalGoals = 0;
  let totalMvp = 0;
  state.players.forEach((p) => { totalGoals += Number(p.goles) || 0; totalMvp += Number(p.mvp) || 0; });
  const avgOvr = state.players.length
    ? (state.players.reduce((a, p) => a + overall(p), 0) / state.players.length).toFixed(1)
    : '–';
  const stats = $('#rankStats');
  if (stats) {
    stats.innerHTML = [
      statCard(totalGoals, 'Goles totales'),
      statCard(totalMvp, 'MVPs'),
      statCard(state.matches.length, 'Actas'),
      statCard(avgOvr, 'Media plantilla')
    ].join('');
  }

  const q = state.rankQuery.trim().toLowerCase();
  const list = state.players.filter((p) => !q || p.nombre.toLowerCase().includes(q));
  const sort = state.rankSort;
  list.sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    if (va < vb) return -sort.dir;
    if (va > vb) return sort.dir;
    return (Number(b.goles) || 0) - (Number(a.goles) || 0);
  });
  const tbody = $('#rankingBody');
  if (tbody) {
    tbody.innerHTML = list.map((p, index) => {
      const ovr = overall(p);
      const pos = safePos(p.posicion);
      const rec = playerRecord(p.id);
      return '<tr>' +
        '<td><span class="rank-num' + (index < 3 ? ' top' : '') + '">#' + (index + 1) + '</span></td>' +
        '<td><div class="stats-player-cell">' + avatarImg(p, '', '') + '<span>' + esc(p.nombre) + '</span></div></td>' +
        '<td class="hide-md"><span class="pos-tag pos-' + pos + '">' + pos + '</span></td>' +
        '<td><b>' + ovr + '</b></td>' +
        '<td><b style="color:var(--accent-text)">' + p.goles + '</b></td>' +
        '<td>' + p.mvp + '</td>' +
        '<td class="hide-md">' + p.partidos + '</td>' +
        '<td class="hide-lg">' + rec.v + '</td>' +
        '<td class="hide-lg">' + (rec.pj ? Math.round(rec.winrate) + '%' : '–') + '</td>' +
        '<td class="hide-md">' + formaHTML(p.id) + '</td>' +
        '<td><button class="table-action" type="button" data-action="edit-player" data-id="' + esc(p.id) + '">Ficha</button></td>' +
      '</tr>';
    }).join('');
  }
  const cards = $('#rankingCards');
  if (cards) {
    cards.innerHTML = list.map((p, index) => {
      const ovr = overall(p);
      const pos = safePos(p.posicion);
      const rec = playerRecord(p.id);
      return '<article class="rank-card" data-player="' + esc(p.id) + '">' +
        '<span class="rank-pos' + (index < 3 ? ' top' : '') + '">#' + (index + 1) + '</span>' +
        avatarImg(p, '', '') +
        '<div class="rc-main"><b>' + esc(p.nombre) + '</b><small><span class="pos-tag pos-' + pos + '">' + pos + '</span> Media ' + ovr + ' · ' + (rec.pj ? Math.round(rec.winrate) + '% victorias' : 'sin actas') + '</small>' + (rec.pj ? formaHTML(p.id) : '') + '</div>' +
        '<div class="rc-metrics"><span><b>' + p.goles + '</b>Goles</span><span><b>' + p.mvp + '</b>MVP</span></div>' +
      '</article>';
    }).join('');
  }
  $$('#rankTable thead th[data-sort]').forEach((th) => {
    const active = th.dataset.sort === sort.key;
    th.classList.toggle('active', active);
    if (active) th.dataset.dir = String(sort.dir);
    else delete th.dataset.dir;
  });
  const empty = $('#rankEmpty');
  if (empty) empty.hidden = state.players.length > 0;
}

/* ================= FICHA DE JUGADOR ================= */
const RADAR_KEYS = [
  ['RIT', 'pac'], ['TIR', 'sho'], ['PAS', 'pas'], ['REG', 'dri'], ['DEF', 'def'], ['FÍS', 'phy']
];
function radarSVG(values) {
  const cx = 110, cy = 112, R = 74;
  const angle = (i) => -Math.PI / 2 + i * Math.PI / 3;
  const point = (i, r) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
  const poly = (r) => RADAR_KEYS.map((_, i) => point(i, r).map((n) => n.toFixed(1)).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1].map((f) =>
    '<polygon class="radar-ring" points="' + poly(R * f) + '"/>').join('');
  const axes = RADAR_KEYS.map((_, i) => {
    const p = point(i, R);
    return '<line class="radar-axis" x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '"/>';
  }).join('');
  const valuesPoly = RADAR_KEYS.map((k, i) => {
    const value = Math.max(1, Math.min(99, Number(values[k[1]]) || 1));
    const p = point(i, R * (value / 99));
    return p.map((n) => n.toFixed(1)).join(',');
  }).join(' ');
  const dots = RADAR_KEYS.map((k, i) => {
    const value = Math.max(1, Math.min(99, Number(values[k[1]]) || 1));
    const p = point(i, R * (value / 99));
    return '<circle class="radar-dot" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="2.4"/>';
  }).join('');
  const labels = RADAR_KEYS.map((k, i) => {
    const p = point(i, R + 19);
    let anchor = 'middle';
    if (p[0] > cx + 6) anchor = 'start';
    else if (p[0] < cx - 6) anchor = 'end';
    return '<text class="radar-label" x="' + p[0].toFixed(1) + '" y="' + (p[1] + 3).toFixed(1) + '" text-anchor="' + anchor + '">' + k[0] + '</text>';
  }).join('');
  return '<svg viewBox="0 0 220 224" role="img" aria-label="Radar de atributos">' +
    rings + axes +
    '<polygon class="radar-shape" points="' + valuesPoly + '"/>' +
    dots + labels +
  '</svg>';
}
function radarFromInputs() {
  const box = $('#playerRadar');
  if (!box) return;
  box.innerHTML = radarSVG({
    pac: attrValue('attrPac'),
    sho: attrValue('attrSho'),
    pas: attrValue('attrPas'),
    dri: attrValue('attrDri'),
    def: attrValue('attrDef'),
    phy: attrValue('attrPhy')
  });
}
function attrValue(id) {
  const el = document.getElementById(id);
  const n = Number(el.value);
  return Math.max(1, Math.min(99, isNaN(n) ? 60 : n));
}
function updateLiveOvr() {
  const ids = ['attrPac', 'attrSho', 'attrPas', 'attrDri', 'attrDef', 'attrPhy'];
  const total = ids.reduce((acc, id) => acc + attrValue(id), 0);
  const el = $('#ovrLive');
  if (el) el.textContent = Math.round(total / ids.length);
  radarFromInputs();
}
function setAttrs(values) {
  const map = { attrPac: 'pac', attrSho: 'sho', attrPas: 'pas', attrDri: 'dri', attrDef: 'def', attrPhy: 'phy' };
  Object.keys(map).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const n = Number(values[map[id]]);
    el.value = n ? n : 60;
  });
  updateLiveOvr();
}
function applyPosPreset() {
  const pos = safePos($('#playerPos').value);
  setAttrs(POS_PRESETS[pos]);
  toast('Atributos ajustados a ' + pos, 'info', 2200);
}
function updatePhotoPreview() {
  const box = $('#photoPreviewBox');
  const img = $('#photoPreviewImg');
  if (state.photo) {
    img.src = state.photo;
    box.hidden = false;
  } else {
    box.hidden = true;
    img.removeAttribute('src');
  }
}
function onPhotoChange(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const size = 180;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
      state.photo = canvas.toDataURL('image/jpeg', 0.72);
      updatePhotoPreview();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}
function renderProfile(player) {
  const block = $('#playerProfile');
  if (!player) {
    block.hidden = true;
    block.innerHTML = '';
    return;
  }
  block.hidden = false;
  const rec = playerRecord(player.id);
  const recent = recentMatchesFor(player.id, 5);
  const rows = recent.map((m) => {
    const [ga, gb] = matchScore(m);
    const inA = (m.teamA || []).some((p) => String(p.id) === String(player.id));
    const goals = Number((m.goals || {})[String(player.id)]) || 0;
    const isMvp = String(m.mvpId) === String(player.id);
    const score = inA ? ga + '–' + gb : gb + '–' + ga;
    return '<div class="profile-row"><span>J' + esc(m.jornada || '?') + '</span>' +
      '<b>Equipo ' + (inA ? 'A' : 'B') + ' · ' + esc(score) + '</b>' +
      '<em>' + (goals ? '⚽' + goals : '') + (isMvp ? ' ⭐' : '') + '</em></div>';
  }).join('');
  block.innerHTML = '<h4>Rendimiento</h4>' +
    '<div class="profile-stats">' +
      '<div class="profile-stat"><b>' + rec.pj + '</b><small>Actas</small></div>' +
      '<div class="profile-stat"><b>' + player.goles + '</b><small>Goles</small></div>' +
      '<div class="profile-stat"><b>' + player.mvp + '</b><small>MVP</small></div>' +
      '<div class="profile-stat"><b>' + (rec.pj ? Math.round(rec.winrate) + '%' : '–') + '</b><small>Victorias</small></div>' +
      '<div class="profile-stat"><b>' + (Number(player.partidos) ? (Number(player.goles) / Number(player.partidos)).toFixed(2) : '–') + '</b><small>Goles/PJ</small></div>' +
    '</div>' +
    '<p class="hint small">' + (rec.pj
      ? rec.v + ' victorias · ' + rec.e + ' empates · ' + rec.d + ' derrotas en actas guardadas.'
      : 'Sus totales vienen de la hoja; aún no hay actas guardadas para calcular victorias.') + '</p>' +
    '<div class="profile-form">' + formaHTML(player.id) + '</div>' +
    '<h4 style="margin-top:14px">Trayectoria reciente</h4>' +
    '<div class="profile-history">' +
      (rows || '<p class="hint small">' + (Number(player.partidos) > 0
        ? 'Sus partidos anteriores no tienen acta guardada. Los nuevos aparecerán aquí.'
        : 'Todavía no ha jugado ninguna acta.') + '</p>') +
    '</div>';
}
function openPlayerModal(id) {
  const player = id ? playerById(id) : null;
  state.editingPlayerId = player ? String(player.id) : null;
  state.photo = player ? (player.foto || '') : '';
  $('#playerModalTitle').textContent = player ? player.nombre : 'Nuevo fichaje';
  $('#playerModalSubtitle').textContent = player
    ? 'Edita sus datos, atributos y consulta su trayectoria.'
    : 'Añade un veterano a la plantilla. Los atributos se pueden ajustar solos según la posición.';
  $('#playerName').value = player ? player.nombre : '';
  $('#playerPos').value = player ? safePos(player.posicion) : 'MED';
  setAttrs(player || POS_PRESETS.MED);
  $('#playerPhoto').value = '';
  const deleteBtn = $('#btnDeletePlayer');
  if (deleteBtn) deleteBtn.hidden = !player;
  const statsEditor = $('#statsEditor');
  if (statsEditor) {
    statsEditor.hidden = !player;
    if (player) {
      $('#statGoles').value = player.goles;
      $('#statMvp').value = player.mvp;
      $('#statPartidos').value = player.partidos;
    }
  }
  updatePhotoPreview();
  renderProfile(player);
  openModal('playerModal');
  setTimeout(() => { try { $('#playerName').focus(); } catch (err) { /* nada */ } }, 80);
}
async function savePlayerForm() {
  const nombre = $('#playerName').value.trim();
  if (!nombre) {
    toast('Introduce un nombre o apodo', 'error');
    $('#playerName').focus();
    return;
  }
  const posicion = safePos($('#playerPos').value);
  const attrs = {
    pac: attrValue('attrPac'),
    sho: attrValue('attrSho'),
    pas: attrValue('attrPas'),
    dri: attrValue('attrDri'),
    def: attrValue('attrDef'),
    phy: attrValue('attrPhy')
  };
  const btn = $('#btnSavePlayer');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Guardando…';
  try {
    if (state.editingPlayerId) {
      const player = playerById(state.editingPlayerId);
      if (!player) throw new Error('Jugador no encontrado');
      const next = Object.assign({}, player, { nombre: nombre, posicion: posicion, foto: state.photo }, attrs);
      if (!$('#statsEditor').hidden) {
        next.goles = Math.max(0, Number($('#statGoles').value) || 0);
        next.mvp = Math.max(0, Number($('#statMvp').value) || 0);
        next.partidos = Math.max(0, Number($('#statPartidos').value) || 0);
      }
      await patchPlayer(next);
      Object.assign(player, next);
      state.matches.forEach((m) => {
        [...(m.teamA || []), ...(m.teamB || [])].forEach((entry) => {
          if (String(entry.id) === String(player.id)) entry.nombre = nombre;
        });
        if (String(m.mvpId) === String(player.id)) m.mvpNombre = nombre;
      });
      persistMatches();
      writePlayerCache();
      renderAll();
      toast('Ficha actualizada', 'success');
    } else {
      const newPlayer = Object.assign({
        id: String(Date.now()) + Math.floor(Math.random() * 90 + 10),
        nombre: nombre,
        posicion: posicion,
        foto: state.photo,
        goles: 0,
        mvp: 0,
        partidos: 0
      }, attrs);
      await postPlayer(newPlayer);
      state.players.push(newPlayer);
      state.selected.add(String(newPlayer.id));
      writePlayerCache();
      persistSelection();
      renderAll();
      toast('¡Fichaje cerrado!', 'success');
    }
    closeModal('playerModal');
  } catch (err) {
    console.error(err);
    toast('No se pudo guardar en Google Sheets. Revisa la conexión.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}
async function deletePlayer(id) {
  const player = playerById(id);
  if (!player) return;
  const ok = await askConfirm({
    title: 'Eliminar a ' + player.nombre,
    message: 'Saldrá de la plantilla y de las convocatorias. Sus actas y su historial se conservan.',
    confirmText: 'Eliminar',
    danger: true
  });
  if (!ok) return;
  try {
    await deletePlayerRemote(player);
    state.players = state.players.filter((p) => String(p.id) !== String(id));
    state.selected.delete(String(id));
    state.draft.A = state.draft.A.filter((x) => String(x) !== String(id));
    state.draft.B = state.draft.B.filter((x) => String(x) !== String(id));
    delete state.draft.goals[String(id)];
    if (String(state.draft.mvpId) === String(id)) state.draft.mvpId = null;
    writePlayerCache();
    persistSelection();
    saveDraft();
    renderAll();
    closeModal('playerModal');
    toast('Jugador eliminado', 'success');
  } catch (err) {
    console.error(err);
    toast('No se pudo eliminar el jugador', 'error');
  }
}

/* ================= AJUSTES / COPIA DE SEGURIDAD ================= */
function updateMatchesPreview() {
  const el = $('#setMatchesPreview');
  if (!el) return;
  const playersUrl = $('#setPlayersApi').value.trim() || DEFAULT_PLAYERS_API;
  const sheet = $('#setMatchesSheet').value.trim();
  const override = $('#setMatchesApi').value.trim();
  if (override) {
    el.textContent = 'Se usará la URL avanzada: ' + override;
  } else if (!sheet) {
    el.textContent = 'Sincronización desactivada: el historial se guardará solo en este dispositivo.';
  } else {
    el.textContent = 'URL derivada: ' + apiWithSheet(playersUrl, sheet);
  }
}
function openSettings() {
  $('#setPlayersApi').value = lsGet(LS.playersApi) || '';
  $('#setMatchesSheet').value = store.matchesSheet;
  $('#setMatchesApi').value = lsGet(LS.matchesApi) || '';
  updateMatchesPreview();
  openModal('settingsModal');
}
async function saveSettings() {
  const playersUrl = $('#setPlayersApi').value.trim();
  const sheet = $('#setMatchesSheet').value.trim();
  const override = $('#setMatchesApi').value.trim();
  if (playersUrl && !/^https?:\/\//i.test(playersUrl)) {
    toast('La URL de la plantilla no parece válida', 'error');
    return;
  }
  if (override && !/^https?:\/\//i.test(override)) {
    toast('La URL avanzada de actas no parece válida', 'error');
    return;
  }
  store.playersApi = playersUrl;
  store.matchesSheet = sheet;
  store.matchesApi = override;
  state.remoteMatchIds = new Set();
  state.remoteWarned = false;
  state.matchesRemoteOk = null;
  closeModal('settingsModal');
  toast('Conexión guardada', 'success');
  await fetchPlayers(true);
  if (!store.matchesApi) {
    toast('Historial en modo local. Escribe «Partidos» para sincronizarlo con tu hoja.', 'info', 6000);
    return;
  }
  const probe = await probeMatchesApi();
  if (!probe.ok) {
    state.matchesRemoteOk = false;
    renderHistory();
    const where = sheet || 'Partidos';
    toast('No se pudo leer la pestaña «' + where + '» (' + probe.reason + '). Revisa que exista y tenga las cabeceras id, jornada, fecha, data.', 'error', 9000);
    return;
  }
  await syncMatchesRemote(true);
}
function exportBackup() {
  const payload = {
    exportedAt: new Date().toISOString(),
    players: state.players,
    matches: state.matches
  };
  downloadFile(JSON.stringify(payload, null, 2), 'jogo-bonito-backup-' + todayISO() + '.json', 'application/json');
  toast('Copia de seguridad descargada', 'success');
}
function exportStatsCSV() {
  if (!state.players.length) {
    toast('No hay jugadores para exportar', 'error');
    return;
  }
  const header = ['Nombre', 'Posición', 'Media', 'Ritmo', 'Tiro', 'Pase', 'Regate', 'Defensa', 'Físico', 'Goles', 'MVPs', 'Partidos', 'Victorias', 'Empates', 'Derrotas', '% Victorias', 'Goles por partido'];
  const rows = state.players
    .slice()
    .sort((a, b) => Number(b.goles) - Number(a.goles) || overall(b) - overall(a))
    .map((p) => {
      const rec = playerRecord(p.id);
      return [
        p.nombre, safePos(p.posicion), overall(p), p.pac, p.sho, p.pas, p.dri, p.def, p.phy,
        p.goles, p.mvp, p.partidos, rec.v, rec.e, rec.d,
        rec.pj ? Math.round(rec.winrate) + '%' : '–',
        Number(p.partidos) ? (Number(p.goles) / Number(p.partidos)).toFixed(2) : '–'
      ];
    });
  const content = '\uFEFF' + [header].concat(rows).map((row) => row.map(csvCell).join(';')).join('\r\n');
  downloadFile(content, 'jogo-bonito-estadisticas-' + todayISO() + '.csv', 'text/csv;charset=utf-8');
  toast('Estadísticas exportadas en CSV', 'success');
}
function shareRanking() {
  if (!state.players.length) {
    toast('Todavía no hay jugadores para compartir', 'error');
    return;
  }
  const list = [...state.players].sort((a, b) =>
    Number(b.goles) - Number(a.goles) || Number(b.mvp) - Number(a.mvp) || overall(b) - overall(a)
  ).slice(0, 10);
  let text = '🏆 *RANKING · JOGO BONITO WALKING F.C.* 🏆\n\n';
  list.forEach((p, i) => {
    const rec = playerRecord(p.id);
    text += (i + 1) + '. *' + p.nombre + '* — ' + p.goles + ' goles · ' + p.mvp + ' MVP · ' +
      (rec.pj ? Math.round(rec.winrate) + '% victorias' : p.partidos + ' PJ') + '\n';
  });
  text += '\n⚽ ' + state.matches.length + ' actas · ' + clubTotals().goals + ' goles';
  copyText(text, 'Ranking copiado para WhatsApp');
}

/* ================= COMPARAR JUGADORES ================= */
function compareOptionsHTML() {
  return [...state.players]
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + ' · ' + safePos(p.posicion) + '</option>')
    .join('');
}
function openCompare() {
  if (state.players.length < 2) {
    toast('Necesitas al menos dos jugadores para comparar', 'error');
    return;
  }
  const opts = compareOptionsHTML();
  $('#compareA').innerHTML = opts;
  $('#compareB').innerHTML = opts;
  const byLevel = [...state.players].sort((a, b) => overall(b) - overall(a));
  $('#compareA').value = byLevel[0].id;
  $('#compareB').value = byLevel[1].id;
  renderCompare();
  openModal('compareModal');
}
function compareRow(label, a, b, max, suffix) {
  const av = Number(a) || 0;
  const bv = Number(b) || 0;
  const top = Math.max(Number(max) || 1, av, bv, 1);
  const aw = Math.max(2, Math.min(100, (av / top) * 100));
  const bw = Math.max(2, Math.min(100, (bv / top) * 100));
  const winA = av > bv ? ' win' : '';
  const winB = bv > av ? ' win' : '';
  return '<div class="cmp-row">' +
    '<span class="cmp-value' + winA + '">' + av + (suffix || '') + '</span>' +
    '<div class="cmp-mid">' +
      '<span class="cmp-label">' + esc(label) + '</span>' +
      '<div class="cmp-bars">' +
        '<span class="cmp-bar a" style="width:' + aw.toFixed(1) + '%"></span>' +
        '<span class="cmp-bar b" style="width:' + bw.toFixed(1) + '%"></span>' +
      '</div>' +
    '</div>' +
    '<span class="cmp-value' + winB + '">' + bv + (suffix || '') + '</span>' +
  '</div>';
}
function renderCompare() {
  const box = $('#compareBody');
  if (!box) return;
  const a = playerById($('#compareA').value);
  const b = playerById($('#compareB').value);
  if (!a || !b) { box.innerHTML = ''; return; }
  const ra = playerRecord(a.id);
  const rb = playerRecord(b.id);
  const rows = [
    ['Media', overall(a), overall(b), 99, ''],
    ['Ritmo', a.pac, b.pac, 99, ''],
    ['Tiro', a.sho, b.sho, 99, ''],
    ['Pase', a.pas, b.pas, 99, ''],
    ['Regate', a.dri, b.dri, 99, ''],
    ['Defensa', a.def, b.def, 99, ''],
    ['Físico', a.phy, b.phy, 99, ''],
    ['Goles', a.goles, b.goles, Math.max(Number(a.goles) || 0, Number(b.goles) || 0), ''],
    ['MVP', a.mvp, b.mvp, Math.max(Number(a.mvp) || 0, Number(b.mvp) || 0), ''],
    ['Partidos', a.partidos, b.partidos, Math.max(Number(a.partidos) || 0, Number(b.partidos) || 0), ''],
    ['Victorias', ra.v, rb.v, Math.max(ra.pj, rb.pj, 1), ''],
    ['% Victorias', Math.round(ra.winrate), Math.round(rb.winrate), 100, '%']
  ];
  let winsA = 0;
  let winsB = 0;
  rows.forEach((r) => {
    if (Number(r[1]) > Number(r[2])) winsA++;
    else if (Number(r[2]) > Number(r[1])) winsB++;
  });
  const verdict = winsA === winsB
    ? 'Duelo igualadísimo: ' + winsA + '–' + winsB + ' en el marcador particular.'
    : (winsA > winsB ? a.nombre : b.nombre) + ' se lleva el duelo ' + Math.max(winsA, winsB) + '–' + Math.min(winsA, winsB) + '.';
  box.innerHTML =
    '<div class="cmp-head">' +
      '<div class="cmp-person">' + avatarImg(a, 'cmp-avatar', '') +
        '<div class="cmp-person-copy"><b>' + esc(a.nombre) + '</b><small>' + safePos(a.posicion) + ' · Media ' + overall(a) + '</small></div></div>' +
      '<span class="cmp-badge">VS</span>' +
      '<div class="cmp-person right">' + avatarImg(b, 'cmp-avatar', '') +
        '<div class="cmp-person-copy"><b>' + esc(b.nombre) + '</b><small>' + safePos(b.posicion) + ' · Media ' + overall(b) + '</small></div></div>' +
    '</div>' +
    '<p class="cmp-verdict">' + esc(verdict) + '</p>' +
    '<div class="cmp-rows">' + rows.map((r) => compareRow(r[0], r[1], r[2], r[3], r[4])).join('') + '</div>' +
    '<p class="cmp-legend"><span class="dot a"></span> ' + esc(a.nombre) +
      ' <span class="dot b"></span> ' + esc(b.nombre) + '</p>';
}

/* ================= PACHANGA ARCADE ================= */
const ARCADE_W = 420;
const ARCADE_H = 280;
const ARCADE_LS = 'jb_arcade_best_v3';
const ARCADE_LABELS = [
  'VAR', '90+', 'CB', '🍺', 'AIRE',
  '🦵', '🥱', 'DEF', '🧊', '2-0',
  'CHANCLA', 'SIESTA', 'RESACA', 'KEBAB', '⚽'
];
const arcade = {
  canvas: null,
  ctx: null,
  started: false,
  running: false,
  paused: false,
  over: false,
  raf: 0,
  last: 0,
  paddle: { x: 165, y: 250, w: 90, h: 9, targetX: 210 },
  ball: { x: 210, y: 239, vx: 0, vy: 0, r: 7.5, stuck: true },
  bricks: [],
  powerups: [],
  floaters: [],
  lives: 3,
  score: 0,
  level: 1,
  best: 0,
  serveAt: 0,
  boostUntil: 0,
  slowUntil: 0,
  flash: null,
  keys: { left: false, right: false },
  pointer: false,
  awaitServe: false
};
function arcadeBasePaddle() { return 90; }
function arcadeSpeed() { return 195 + (arcade.level - 1) * 20; }
function arcadeRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
function arcadeBuildBricks() {
  arcade.bricks = [];
  const cols = 5;
  const rows = 3;
  const side = 14;
  const gap = 5;
  const top = 30;
  const bh = 20;
  const bw = (ARCADE_W - side * 2 - gap * (cols - 1)) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const index = (r * cols + c + (arcade.level - 1) * 4) % ARCADE_LABELS.length;
      arcade.bricks.push({
        x: side + c * (bw + gap),
        y: top + r * (bh + gap),
        w: bw,
        h: bh,
        row: r,
        label: ARCADE_LABELS[index],
        alive: true
      });
    }
  }
}
function arcadeServe(delay, waitTap) {
  const b = arcade.ball;
  b.stuck = true;
  b.vx = 0;
  b.vy = 0;
  b.x = arcade.paddle.x + arcade.paddle.w / 2;
  b.y = arcade.paddle.y - b.r - 2;
  arcade.awaitServe = !!waitTap;
  arcade.serveAt = performance.now() + (delay == null ? 800 : delay);
}
function arcadeLaunch() {
  const b = arcade.ball;
  arcade.awaitServe = false;
  arcade.flash = null;
  const speed = arcadeSpeed();
  const dir = Math.random() < 0.5 ? -1 : 1;
  b.vx = dir * speed * 0.52;
  b.vy = -speed * 0.85;
  b.stuck = false;
}
function arcadeFloater(x, y, text, color) {
  arcade.floaters.push({ x: x, y: y, text: text, color: color || '#d9ff57', life: 1.1 });
}
function arcadeFlash(text) {
  arcade.flash = { text: text, until: performance.now() + 1800 };
}
function arcadeUpdateHud() {
  const set = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
  set('#arcadeScore', arcade.score);
  set('#arcadeLives', arcade.lives);
  set('#arcadeLevel', arcade.level);
  set('#arcadeBest', arcade.best);
  const pauseBtn = $('#arcadePause');
  if (pauseBtn) pauseBtn.textContent = arcade.running ? 'Pausa' : arcade.paused ? 'Seguir' : 'Pausa';
}
function arcadeOverlay(title, text, button) {
  const box = $('#arcadeOverlay');
  if (!box) return;
  $('#arcadeOverlayTitle').textContent = title;
  $('#arcadeOverlayText').textContent = text;
  $('#arcadeStart').textContent = button;
  box.classList.remove('is-hidden');
}
function arcadeHideOverlay() {
  const box = $('#arcadeOverlay');
  if (box) box.classList.add('is-hidden');
}
function arcadeResetPaddleWidth() {
  const p = arcade.paddle;
  const center = p.x + p.w / 2;
  p.w = arcadeBasePaddle();
  p.x = Math.max(0, Math.min(ARCADE_W - p.w, center - p.w / 2));
  p.targetX = p.x + p.w / 2;
}
function arcadeNewGame() {
  arcade.started = true;
  arcade.over = false;
  arcade.paused = false;
  arcade.score = 0;
  arcade.lives = 3;
  arcade.level = 1;
  arcade.powerups = [];
  arcade.floaters = [];
  arcade.flash = null;
  arcade.boostUntil = 0;
  arcade.slowUntil = 0;
  arcadeResetPaddleWidth();
  arcade.paddle.x = (ARCADE_W - arcade.paddle.w) / 2;
  arcade.paddle.targetX = ARCADE_W / 2;
  arcadeBuildBricks();
  arcadeServe(0, true);
  arcadeFlash('Toca el campo para sacar');
  arcade.running = true;
  arcade.last = 0;
  arcadeHideOverlay();
  arcadeUpdateHud();
  if (arcade.canvas) arcade.canvas.focus({ preventScroll: true });
  cancelAnimationFrame(arcade.raf);
  arcade.raf = requestAnimationFrame(arcadeLoop);
}
function arcadePause(show) {
  if (!arcade.running) return;
  arcade.running = false;
  arcade.paused = true;
  cancelAnimationFrame(arcade.raf);
  arcade.last = 0;
  arcadeUpdateHud();
  if (show !== false) {
    arcadeOverlay('En el banquillo', 'La pachanga espera. Las rodillas agradecen el descanso. Cuando quieras, seguimos.', 'Seguir');
  }
}
function arcadeResume() {
  if (arcade.running) return;
  if (!arcade.started || arcade.over) { arcadeNewGame(); return; }
  arcade.paused = false;
  arcade.running = true;
  arcade.last = 0;
  arcadeHideOverlay();
  arcadeUpdateHud();
  if (arcade.canvas) arcade.canvas.focus({ preventScroll: true });
  arcade.raf = requestAnimationFrame(arcadeLoop);
}
function arcadeGameOver() {
  arcade.running = false;
  arcade.over = true;
  arcade.paused = false;
  cancelAnimationFrame(arcade.raf);
  if (arcade.score > arcade.best) {
    arcade.best = arcade.score;
    lsSet(ARCADE_LS, String(arcade.best));
  }
  arcadeUpdateHud();
  const text = arcade.score > 0
    ? 'Has hecho ' + arcade.score + ' puntos. Récord: ' + arcade.best + '. Mañana dirás que fue el viento.'
    : 'Cero puntos. Ni el viento te salva. Otra pachanga y a por el récord.';
  arcadeOverlay('Fin de la pachanga', text, 'Otra pachanga');
}
function arcadeLoseLife() {
  arcade.lives -= 1;
  if (arcade.lives <= 0) {
    arcadeUpdateHud();
    arcadeGameOver();
    return;
  }
  arcadeResetPaddleWidth();
  arcadeFlash('Toca para sacar');
  arcadeServe(0, true);
  arcadeUpdateHud();
}
function arcadeApplyPower(type, now) {
  if (type === 'beer') {
    const p = arcade.paddle;
    const center = p.x + p.w / 2;
    p.w = 116;
    p.x = Math.max(0, Math.min(ARCADE_W - p.w, center - p.w / 2));
    p.targetX = p.x + p.w / 2;
    arcade.boostUntil = now + 9000;
    arcadeFloater(p.x + p.w / 2, p.y - 12, 'Cerveza: defensa más ancha', '#ffd25e');
  } else if (type === 'ice') {
    arcade.slowUntil = now + 6000;
    arcadeFloater(arcade.paddle.x + arcade.paddle.w / 2, arcade.paddle.y - 12, 'Hielo: rodillas frescas', '#72d5ff');
  } else if (type === 'heart') {
    arcade.lives = Math.min(5, arcade.lives + 1);
    arcadeFloater(arcade.paddle.x + arcade.paddle.w / 2, arcade.paddle.y - 12, 'Vida extra: el fisio aprueba', '#3ddc84');
  }
  arcadeUpdateHud();
}
function arcadeUpdate(dt, now) {
  const W = ARCADE_W;
  const H = ARCADE_H;
  const p = arcade.paddle;
  const b = arcade.ball;

  if (arcade.keys.left) p.targetX -= 380 * dt;
  if (arcade.keys.right) p.targetX += 380 * dt;
  p.targetX = Math.max(p.w / 2, Math.min(W - p.w / 2, p.targetX));
  p.x += (p.targetX - (p.x + p.w / 2)) * Math.min(1, dt * 16);
  p.x = Math.max(0, Math.min(W - p.w, p.x));
  if (now > arcade.boostUntil && p.w !== arcadeBasePaddle()) arcadeResetPaddleWidth();

  if (b.stuck) {
    b.x = p.x + p.w / 2;
    b.y = p.y - b.r - 2;
    if (!arcade.awaitServe && now >= arcade.serveAt) arcadeLaunch();
  } else {
    const slow = now < arcade.slowUntil ? 0.72 : 1;
    b.x += b.vx * dt * slow;
    b.y += b.vy * dt * slow;
    if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); }

    if (b.vy > 0 && b.y + b.r >= p.y && b.y - b.r <= p.y + p.h && b.x >= p.x - b.r && b.x <= p.x + p.w + b.r) {
      const rel = Math.max(-1, Math.min(1, (b.x - (p.x + p.w / 2)) / (p.w / 2)));
      const speed = arcadeSpeed();
      const angle = rel * 0.95;
      b.vx = Math.sin(angle) * speed;
      b.vy = -Math.cos(angle) * speed;
      b.y = p.y - b.r - 0.5;
      if (Math.random() < 0.16) arcadeFloater(b.x, b.y - 10, '¡Despeje!', '#d9ff57');
    }

    for (const brick of arcade.bricks) {
      if (!brick.alive) continue;
      if (b.x + b.r > brick.x && b.x - b.r < brick.x + brick.w && b.y + b.r > brick.y && b.y - b.r < brick.y + brick.h) {
        brick.alive = false;
        const overlapX = Math.min(b.x + b.r - brick.x, brick.x + brick.w - (b.x - b.r));
        const overlapY = Math.min(b.y + b.r - brick.y, brick.y + brick.h - (b.y - b.r));
        if (overlapX < overlapY) b.vx *= -1;
        else b.vy *= -1;
        arcade.score += 10 * arcade.level;
        if (Math.random() < 0.15) {
          const roll = Math.random();
          const type = roll < 0.5 ? 'beer' : roll < 0.88 ? 'ice' : 'heart';
          arcade.powerups.push({ x: brick.x + brick.w / 2, y: brick.y + brick.h / 2, type: type, vy: 82 });
        }
        if (Math.random() < 0.3) arcadeFloater(brick.x + brick.w / 2, brick.y, '¡Fuera!', '#ff6b6b');
        arcadeUpdateHud();
        break;
      }
    }

    if (b.y - b.r > H) arcadeLoseLife();
    if (arcade.running && arcade.bricks.every((x) => !x.alive)) {
      arcade.level += 1;
      arcadeBuildBricks();
      arcadeResetPaddleWidth();
      arcadeServe(0, true);
      arcadeFlash('Nivel ' + arcade.level + ' · la resaca aprieta');
      arcadeUpdateHud();
    }
  }

  arcade.powerups = arcade.powerups.filter((pw) => {
    pw.y += pw.vy * dt;
    if (pw.y > p.y - 6 && pw.y < p.y + p.h + 6 && pw.x > p.x - 10 && pw.x < p.x + p.w + 10) {
      arcadeApplyPower(pw.type, now);
      return false;
    }
    return pw.y < H + 20;
  });

  arcade.floaters = arcade.floaters.filter((f) => {
    f.life -= dt;
    f.y -= 16 * dt;
    return f.life > 0;
  });
}
function arcadeDraw() {
  const ctx = arcade.ctx;
  if (!ctx) return;
  const W = ARCADE_W;
  const H = ARCADE_H;
  ctx.clearRect(0, 0, W, H);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0c1a10');
  bg.addColorStop(1, '#060b07');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 7; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,.018)';
      ctx.fillRect((W / 7) * i, 0, W / 7, H);
    }
  }
  ctx.strokeStyle = 'rgba(217,255,87,.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(W / 2 - 58, H - 34, 116, 34);
  ctx.font = '700 44px "Space Grotesk", Inter, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,.035)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JB', W / 2, H / 2 + 4);

  const palette = [
    { fill: 'rgba(217,255,87,.17)', stroke: 'rgba(217,255,87,.55)', text: '#d9ff57' },
    { fill: 'rgba(114,213,255,.15)', stroke: 'rgba(114,213,255,.5)', text: '#9be4ff' },
    { fill: 'rgba(255,210,94,.14)', stroke: 'rgba(255,210,94,.5)', text: '#ffd25e' }
  ];
  arcade.bricks.forEach((brick) => {
    if (!brick.alive) return;
    const c = palette[brick.row % palette.length];
    arcadeRoundRect(ctx, brick.x, brick.y, brick.w, brick.h, 5);
    ctx.fillStyle = c.fill;
    ctx.fill();
    ctx.strokeStyle = c.stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '700 11px Inter, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.fillStyle = c.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(brick.label, brick.x + brick.w / 2, brick.y + brick.h / 2 + 0.5);
  });

  arcade.powerups.forEach((pw) => {
    const icon = pw.type === 'beer' ? '🍺' : pw.type === 'ice' ? '🧊' : '❤️';
    ctx.font = '16px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, pw.x, pw.y);
  });

  const p = arcade.paddle;
  ctx.save();
  ctx.shadowColor = 'rgba(217,255,87,.55)';
  ctx.shadowBlur = 14;
  const pg = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y);
  pg.addColorStop(0, '#d9ff57');
  pg.addColorStop(1, '#b8e82f');
  arcadeRoundRect(ctx, p.x, p.y, p.w, p.h, 5);
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(8,18,6,.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(p.x + 9, p.y + p.h / 2);
  ctx.lineTo(p.x + p.w - 9, p.y + p.h / 2);
  ctx.stroke();

  const b = arcade.ball;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.x * 0.015);
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fillStyle = '#f7fbf1';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#0b1206';
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
    const px = Math.cos(a) * b.r * 0.42;
    const py = Math.sin(a) * b.r * 0.42;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#101810';
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,24,16,.85)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * b.r * 0.42, Math.sin(a) * b.r * 0.42);
    ctx.lineTo(Math.cos(a) * b.r * 0.98, Math.sin(a) * b.r * 0.98);
    ctx.stroke();
  }
  ctx.restore();

  arcade.floaters.forEach((f) => {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = '700 10px Inter, sans-serif';
    ctx.fillStyle = f.color;
    ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  });

  if (arcade.awaitServe) {
    ctx.font = '800 8px Inter, sans-serif';
    ctx.fillStyle = 'rgba(217,255,87,.85)';
    ctx.textAlign = 'center';
    ctx.fillText('TOCA EL CAMPO PARA SACAR', W / 2, H - 56);
  }

  if (arcade.flash && performance.now() < arcade.flash.until) {
    const alpha = Math.min(1, (arcade.flash.until - performance.now()) / 400);
    ctx.globalAlpha = alpha;
    ctx.font = '700 13px "Space Grotesk", Inter, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(arcade.flash.text).width;
    arcadeRoundRect(ctx, W / 2 - tw / 2 - 12, H - 76, tw + 24, 24, 10);
    ctx.fillStyle = 'rgba(7,17,10,.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217,255,87,.45)';
    ctx.stroke();
    ctx.fillStyle = '#d9ff57';
    ctx.fillText(arcade.flash.text, W / 2, H - 63);
    ctx.globalAlpha = 1;
  }
}
function arcadeLoop(ts) {
  if (!arcade.running) return;
  const dt = arcade.last ? Math.min(0.033, (ts - arcade.last) / 1000) : 0;
  arcade.last = ts;
  arcadeUpdate(dt, ts);
  arcadeDraw();
  arcade.raf = requestAnimationFrame(arcadeLoop);
}
function arcadeResize() {
  const canvas = arcade.canvas;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(260, Math.round(rect.width || ARCADE_W));
  const H = Math.round(W * (ARCADE_H / ARCADE_W));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(W * dpr);
  const bh = Math.round(H * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const sx = bw / ARCADE_W;
  const sy = bh / ARCADE_H;
  arcade.ctx.setTransform(sx, 0, 0, sy, 0, 0);
  if (!arcade.running) arcadeDraw();
}
function arcadePointerX(e) {
  const rect = arcade.canvas.getBoundingClientRect();
  return ((e.clientX - rect.left) / rect.width) * ARCADE_W;
}
function arcadeOnTabChange(tab) {
  if (!arcade.canvas) return;
  if (tab !== 'inicio' && arcade.running) arcadePause();
  if (tab === 'inicio') requestAnimationFrame(arcadeResize);
}
function initArcade() {
  const canvas = $('#arcadeCanvas');
  if (!canvas) return;
  arcade.canvas = canvas;
  arcade.ctx = canvas.getContext('2d');
  arcade.best = Number(lsGet(ARCADE_LS)) || 0;
  arcade.paddle.x = (ARCADE_W - arcade.paddle.w) / 2;
  arcade.paddle.targetX = ARCADE_W / 2;
  arcadeBuildBricks();
  arcadeServe(0);
  arcade.ball.stuck = true;
  arcadeUpdateHud();

  $('#arcadeStart').addEventListener('click', () => {
    if (arcade.running) return;
    if (arcade.paused && !arcade.over) arcadeResume();
    else arcadeNewGame();
  });
  $('#arcadePause').addEventListener('click', () => {
    if (arcade.running) arcadePause();
    else if (arcade.paused) arcadeResume();
  });
  $('#arcadeRestart').addEventListener('click', () => {
    arcade.started = true;
    arcadeNewGame();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!arcade.running) return;
    arcade.pointer = true;
    arcade.paddle.targetX = Math.max(arcade.paddle.w / 2, Math.min(ARCADE_W - arcade.paddle.w / 2, arcadePointerX(e)));
    if (arcade.awaitServe && arcade.ball.stuck) arcadeLaunch();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* nada */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!arcade.running || !arcade.pointer) return;
    arcade.paddle.targetX = Math.max(arcade.paddle.w / 2, Math.min(ARCADE_W - arcade.paddle.w / 2, arcadePointerX(e)));
    e.preventDefault();
  });
  const release = (e) => {
    arcade.pointer = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* nada */ }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      arcade.keys.left = true;
      if (arcade.awaitServe && arcade.ball.stuck) arcadeLaunch();
      e.preventDefault();
    } else if (e.key === 'ArrowRight') {
      arcade.keys.right = true;
      if (arcade.awaitServe && arcade.ball.stuck) arcadeLaunch();
      e.preventDefault();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (arcade.awaitServe && arcade.ball.stuck) arcadeLaunch();
      else if (arcade.running) arcadePause();
      else if (arcade.paused) arcadeResume();
    }
  });
  canvas.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') arcade.keys.left = false;
    if (e.key === 'ArrowRight') arcade.keys.right = false;
  });

  window.addEventListener('resize', arcadeResize);
  if (window.ResizeObserver) {
    try { new ResizeObserver(() => arcadeResize()).observe(canvas); } catch (err) { /* nada */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && arcade.running) arcadePause();
  });
  arcadeResize();
  arcadeUpdateHud();
}

/* ================= EVENTOS ================= */
function bindEvents() {
  $$('.tab-btn').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  $('#searchInput').addEventListener('input', (e) => { state.search = e.target.value; renderPlayers(); });
  $('#posChips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-pos]');
    if (!chip) return;
    state.posFilter = chip.dataset.pos;
    $$('#posChips .chip').forEach((c) => c.classList.toggle('active', c === chip));
    renderPlayers();
  });
  $('#btnSelectAll').addEventListener('click', toggleSelectAll);
  $('#btnNewPlayer').addEventListener('click', () => openPlayerModal(null));
  $('#btnGenerate').addEventListener('click', () => generateBalancedTeams(false));
  $('#playerSort').addEventListener('change', (e) => {
    state.playerSort = e.target.value;
    renderPlayers();
  });
  $('#viewToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (!btn) return;
    state.playerView = btn.dataset.view === 'list' ? 'list' : 'cards';
    lsSet(LS.playerView, state.playerView);
    renderPlayers();
  });
  $('#playersGrid').addEventListener('click', (e) => {
    const card = e.target.closest('.player-card, .player-row');
    if (!card) return;
    const action = e.target.closest('[data-action]');
    if (action) {
      if (action.dataset.action === 'edit') openPlayerModal(card.dataset.id);
      else if (action.dataset.action === 'delete') deletePlayer(card.dataset.id);
      return;
    }
    togglePlayerSelection(card.dataset.id);
  });
  const dockBtn = $('#dockGenerate');
  if (dockBtn) dockBtn.addEventListener('click', () => generateBalancedTeams(false));

  $('#matchJornada').addEventListener('change', (e) => { state.draft.jornada = e.target.value; saveDraft(); });
  $('#matchFecha').addEventListener('change', (e) => { state.draft.fecha = e.target.value || todayISO(); saveDraft(); });
  $('#matchNotas').addEventListener('input', (e) => { state.draft.notas = e.target.value; saveDraft(); });
  $('#btnShuffle').addEventListener('click', () => generateBalancedTeams(true));
  $('#btnWhatsapp').addEventListener('click', copyTeamsToClipboard);
  $('#btnSaveMatch').addEventListener('click', saveNewMatch);
  $('#listTeamA').addEventListener('click', onMatchClick);
  $('#listTeamB').addEventListener('click', onMatchClick);
  [['.team-box-a', 'A'], ['.team-box-b', 'B']].forEach(([sel, team]) => {
    const box = $(sel);
    if (!box) return;
    box.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      box.classList.add('drag-over');
    });
    box.addEventListener('dragleave', (e) => {
      if (!box.contains(e.relatedTarget)) box.classList.remove('drag-over');
    });
    box.addEventListener('drop', (e) => {
      e.preventDefault();
      box.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      if (id) movePlayerTo(id, team);
    });
  });
  document.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.team-row[data-id]');
    if (!row) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', row.dataset.id);
    row.classList.add('dragging');
  });
  document.addEventListener('dragend', (e) => {
    const row = e.target.closest('.team-row');
    if (row) row.classList.remove('dragging');
    $$('.team-box').forEach((b) => b.classList.remove('drag-over'));
  });

  $('#historyList').addEventListener('click', onHistoryClick);
  $('#btnSyncMatches').addEventListener('click', () => syncMatchesRemote(false));
  $('#historySearch').addEventListener('input', (e) => {
    state.historyQuery = e.target.value;
    renderHistory();
  });
  $('#historyFilters').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-history-filter]');
    if (!chip) return;
    state.historyFilter = chip.dataset.historyFilter;
    renderHistory();
  });

  const dashLast = $('#dashLastMatch');
  if (dashLast) dashLast.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dash-action]');
    if (!btn) return;
    if (btn.dataset.dashAction === 'edit') openMatchEditor(btn.dataset.id);
    else if (btn.dataset.dashAction === 'share') shareMatch(btn.dataset.id);
  });
  const dashScorers = $('#dashTopScorers');
  if (dashScorers) dashScorers.addEventListener('click', (e) => {
    const row = e.target.closest('[data-player]');
    if (row) openPlayerModal(row.dataset.player);
  });

  $('#editListA').addEventListener('click', onEditorListClick);
  $('#editListB').addEventListener('click', onEditorListClick);
  $('#btnAddA').addEventListener('click', () => addToEditor('teamA'));
  $('#btnAddB').addEventListener('click', () => addToEditor('teamB'));
  $('#btnSaveEdits').addEventListener('click', saveMatchEdits);
  $('#editMvp').addEventListener('change', (e) => {
    if (state.editingMatch) state.editingMatch.mvpId = e.target.value || null;
  });

  $('#rankSearch').addEventListener('input', (e) => { state.rankQuery = e.target.value; renderRanking(); });
  const rankHead = $('#rankTable').querySelector('thead');
  rankHead.addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const key = th.dataset.sort;
    if (state.rankSort.key === key) {
      state.rankSort.dir *= -1;
    } else {
      state.rankSort = { key: key, dir: (key === 'nombre' || key === 'posicion') ? 1 : -1 };
    }
    renderRanking();
  });
  $('#podium').addEventListener('click', (e) => {
    const card = e.target.closest('[data-player]');
    if (!card) return;
    openPlayerModal(card.dataset.player);
  });
  $('#rankingBody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="edit-player"]');
    if (!btn) return;
    openPlayerModal(btn.dataset.id);
  });
  const rankCards = $('#rankingCards');
  if (rankCards) rankCards.addEventListener('click', (e) => {
    const card = e.target.closest('[data-player]');
    if (card) openPlayerModal(card.dataset.player);
  });
  $$('[data-share-ranking]').forEach((btn) => btn.addEventListener('click', shareRanking));
  $('#btnCompare').addEventListener('click', openCompare);
  $('#compareA').addEventListener('change', renderCompare);
  $('#compareB').addEventListener('change', renderCompare);
  $('#btnTheme').addEventListener('click', toggleTheme);
  $('#btnThemeTop').addEventListener('click', toggleTheme);
  $$('[data-open-settings]').forEach((btn) => btn.addEventListener('click', openSettings));

  $('#playerPhoto').addEventListener('change', onPhotoChange);
  $('#btnClearPhoto').addEventListener('click', () => {
    state.photo = '';
    $('#playerPhoto').value = '';
    updatePhotoPreview();
  });
  $('#btnSavePlayer').addEventListener('click', savePlayerForm);
  $('#btnPosPreset').addEventListener('click', applyPosPreset);
  $$('#playerModal input[type="number"]').forEach((input) => input.addEventListener('input', updateLiveOvr));

  $('#btnRefresh').addEventListener('click', () => fetchPlayers(true));
  $('#btnSettings').addEventListener('click', openSettings);
  $('#btnSaveSettings').addEventListener('click', saveSettings);
  ['#setPlayersApi', '#setMatchesSheet', '#setMatchesApi'].forEach((sel) => {
    const el = $(sel);
    if (el) el.addEventListener('input', updateMatchesPreview);
  });
  $('#btnRetryLoad').addEventListener('click', () => fetchPlayers(true));
  $('#syncPill').addEventListener('click', () => fetchPlayers(true));
  $('#confirmOk').addEventListener('click', () => resolveConfirm(true));
  $('#confirmCancel').addEventListener('click', () => resolveConfirm(false));

  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close]');
    if (closer) closeModal(closer.dataset.close);
    const overlay = e.target.closest('.modal-overlay');
    if (overlay && e.target === overlay) {
      if (overlay.id === 'confirmModal') resolveConfirm(false);
      else closeModal(overlay.id);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const confirmBox = document.getElementById('confirmModal');
    if (confirmBox && confirmBox.classList.contains('open')) { resolveConfirm(false); return; }
    const open = $$('.modal-overlay.open').pop();
    if (open) closeModal(open.id);
  });
  window.addEventListener('online', () => {
    state.online = true;
    setSyncState('ok');
    backgroundSync();
  });
  window.addEventListener('offline', () => {
    state.online = false;
    setSyncState('error', 'Sin conexión');
  });
}

/* ================= ARRANQUE ================= */
async function bootstrap() {
  applyTheme(lsGet(LS.theme) || 'dark');
  state.playerView = lsGet(LS.playerView) === 'list' ? 'list' : 'cards';
  state.draft = readDraft() || blankDraft();
  setSyncState('local', 'Cargando…');
  state.matches = readMatches();
  bindEvents();
  initArcade();
  renderHistory();
  renderDash();
  switchTab(lsGet(LS.tab) || 'inicio');
  await fetchPlayers(false);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}




