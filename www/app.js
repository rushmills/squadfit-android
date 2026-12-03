import { createBackend, DEMO } from './data.js';
import { buildPlan, TIPS } from './mealplan.js';
import { ic, tile } from './icons.js';
import { createStepCounter } from './steps.js';

// ============ Version check: phones always get the newest app ============
const APP_VERSION = '202612031614';
async function checkForUpdate() {
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const live = (await r.text()).trim();
    // Don't reload in the middle of a walk
    // Reload once per new version (never loop), and not in the middle of a walk
    if (live && live !== APP_VERSION && !document.querySelector('.live') && sessionStorage.getItem('squadfit-updated') !== live) { sessionStorage.setItem('squadfit-updated', live); location.reload(); }
  } catch { }
}
setTimeout(checkForUpdate, 1500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkForUpdate(); });

// ============ Helpers ============
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = (d) => d.toLocaleDateString('en-CA');
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const prettyDay = (s) => {
  if (s === today()) return 'Today';
  if (s === addDays(today(), -1)) return 'Yesterday';
  return new Date(s + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
const fmt1 = (n) => (Math.round((n || 0) * 10) / 10).toString();
const fmtInt = (n) => Math.round(n || 0).toLocaleString();
const initials = (name) => (name || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const CFG = window.SQUADFIT_CONFIG || {};
// ---- Two squads: each phone remembers its squad's invite code; people only ever see their own squad ----
const SQ_CODE = 'squadfit-squad-code', SQ_ID = 'squadfit-squad-id', SQ_ACTIVE = 'squadfit-active-squad';
const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { } };
const squadCfg = (id) => (CFG.squads || {})[id] || (id === 'a' || !id ? { names: CFG.squadNames || ['Jill', 'Rush', 'Toni', 'Tiffy'], backgroundImage: CFG.backgroundImage || 'assets/squad-bg.jpg' } : { names: [], backgroundImage: '' });
const squadBg = (id) => squadCfg(id).backgroundImage || '';
const curBg = () => squadBg(state.squad || lsGet(SQ_ID));
const rememberSquad = (id, code) => { if (code) lsSet(SQ_CODE, code); if (id) lsSet(SQ_ID, id); lsSet('squadfit-splash', squadBg(id) || 'none'); };
(() => { try {   // Invite link: ?join=CODE
  const q = new URLSearchParams(location.search), j = q.get('join');
  if (j) { lsSet(SQ_CODE, j.trim().toLowerCase()); lsSet(SQ_ID, ''); q.delete('join'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
} catch { } })();
const SQUAD_PIC = { id: 'squad', label: 'The Squad', get src() { return curBg(); } };
const MEMBER_PICS = CFG.memberPictures || {};
// A picture the person uploaded wins; otherwise the squad picture made for them
const ownPic = (p) => !p ? null : p.avatar_url ? { id: 'own', label: p.display_name, src: p.avatar_url } : MEMBER_PICS[p.username] ? { id: 'own', label: p.display_name, src: MEMBER_PICS[p.username] } : null;
const picFor = (p) => ownPic(p) || (curBg() ? SQUAD_PIC : null);
const hasOwnPic = (p) => !!ownPic(p);
const avatar = (p, cls = '') => hasOwnPic(p)
  ? `<div class="avatar img ${cls}" style="background-image:url('${esc(ownPic(p).src)}');box-shadow:0 0 0 2px ${esc(p.color || '#555')}"></div>`
  : `<div class="avatar ${cls}" style="background:${esc(p?.color || '#555')}">${esc(initials(p?.display_name))}</div>`;
const COLORS = ['#ff2fa6', '#a855f7', '#ffc94d', '#38bdf8', '#22c55e', '#f97316', '#ec4899', '#14b8a6'];

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
function openSheet(html, mount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-backdrop"><div class="sheet"><div class="grab"></div>${html}</div></div>`;
  const bd = $('.sheet-backdrop', root);
  bd.addEventListener('click', (e) => { if (e.target === bd) closeSheet(); });
  mount && mount($('.sheet', root));
}
function closeSheet() { $('#sheet-root').innerHTML = ''; }

// ============ Exercise catalog ============
const CATALOG = {
  'Cardio': ['Walking', 'Running', 'Treadmill', 'Elliptical', 'Cycling / Spin', 'Stair climber', 'Rowing', 'Jump rope', 'HIIT', 'Dance / Zumba'],
  'Upper Body': ['Push-ups', 'Bench press', 'Shoulder press', 'Lat pulldown', 'Pull-ups', 'Seated row', 'Chest fly'],
  'Lower Body': ['Squats', 'Lunges', 'Deadlifts', 'Leg press', 'Hip thrusts', 'Step-ups', 'Calf raises'],
  'Chest': ['Bench press', 'Incline press', 'Chest fly', 'Push-ups', 'Cable crossover'],
  'Back': ['Lat pulldown', 'Pull-ups', 'Bent-over row', 'Seated row', 'Back extensions'],
  'Shoulders': ['Shoulder press', 'Lateral raises', 'Front raises', 'Rear delt fly', 'Arnold press'],
  'Biceps': ['Dumbbell curls', 'Hammer curls', 'Barbell curls', 'Preacher curls', 'Cable curls'],
  'Triceps': ['Tricep dips', 'Overhead extension', 'Cable pushdown', 'Skull crushers', 'Close-grip push-ups'],
  'Legs': ['Squats', 'Leg extensions', 'Hamstring curls', 'Bulgarian split squats', 'Wall sit', 'Calf raises'],
  'Glutes': ['Glute bridges', 'Hip thrusts', 'Kickbacks', 'Sumo squats', 'Abductor machine'],
  'Core / Abs': ['Plank', 'Crunches', 'Russian twists', 'Leg raises', 'Mountain climbers', 'Bicycle crunches'],
  'Full Body': ['Burpees', 'Circuit training', 'Kettlebell swings', 'Bootcamp class', 'CrossFit WOD'],
  'Stretching / Yoga': ['Yoga', 'Pilates', 'Stretching', 'Mobility work'],
  'Sports': ['Basketball', 'Football', 'Netball', 'Swimming', 'Tennis', 'Volleyball'],
  'Other': []
};
const MET = { 'Cardio': 7, 'Full Body': 8, 'Sports': 7, 'Stretching / Yoga': 2.5, 'Core / Abs': 4 };
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
// Quick picks: common meals with rough calories for a regular plate (tap, then adjust if you like)
const QUICK_MEALS = [
  ['Ackee & saltfish + 2 boiled dumplings', 650], ['Callaloo & saltfish + boiled banana', 400], ['Cornmeal porridge (1 bowl)', 350],
  ['Peanut porridge (1 bowl)', 450], ['Fried dumpling (1)', 180], ['Bun & cheese', 450], ['Egg sandwich', 350],
  ['Hard dough bread & butter (2 slices)', 300], ['Beef patty', 450], ['Patty in coco bread', 700],
  ['Brown stew chicken + rice & peas', 750], ['Jerk chicken (quarter) + festival', 750], ['Curry goat + white rice', 700],
  ['Oxtail + rice & peas', 850], ['Escovitch fish + bammy', 600], ['Steamed fish + crackers', 450],
  ['Chicken foot soup (1 bowl)', 300], ['Red peas soup (1 bowl)', 400], ['Grilled chicken salad', 350],
  ['Fruit (mango, banana or apple)', 100], ['Protein shake', 200], ['Smoothie', 250]
];

// ============ State ============
let api, me, privateStats = null, profiles = [], goals = {};
let allProfiles = [], mySquads = null, squadMem = null;   // everyone I can see (all my squads) / my squads / who's in which
// Only show the people in the squad I'm looking at (plus me)
function applySquad() {
  if (!mySquads || !squadMem) { profiles = allProfiles; return; }
  profiles = allProfiles.filter(p => p.id === me.id || squadMem.some(m => m.squad_id === state.squad && m.user_id === p.id));
  if (!profiles.some(p => p.id === state.viewUser)) state.viewUser = me.id;
}
async function loadPeople() {
  [allProfiles, mySquads, squadMem] = await Promise.all([api.listProfiles(), api.mySquads ? api.mySquads() : null, api.squadMembers ? api.squadMembers() : null]);
  if (mySquads && !mySquads.length) mySquads = null;
  if (mySquads) {
    const ids = mySquads.map(q => q.id);
    state.squad = [state.squad, lsGet(SQ_ACTIVE), lsGet(SQ_ID)].find(x => x && ids.includes(x)) || ids[0];
    const q = mySquads.find(x => x.id === state.squad); rememberSquad(q.id, q.code);
  }
  applySquad();
}
const squadName = (id) => mySquads?.find(q => q.id === id)?.name || '';
function squadSwitch() {
  if (!mySquads || mySquads.length < 2) return '';
  return `<div class="seg squad-switch">${mySquads.map(q => `<button data-sq="${esc(q.id)}" class="${q.id === state.squad ? 'on' : ''}">${esc(q.name)}</button>`).join('')}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-sq]'); if (!b || b.dataset.sq === state.squad) return;
  state.squad = b.dataset.sq; lsSet(SQ_ACTIVE, state.squad);
  const q = mySquads.find(x => x.id === state.squad); rememberSquad(q.id, q.code);
  applySquad(); render();
});
const state = { tab: 'today', viewUser: null, calMonth: today().slice(0, 7), foodDay: today(), trackMode: 'move' };
const byId = (id) => profiles.find(p => p.id === id);
const isMe = (id) => id === me?.id;

// ============ Calories ============
const weightLb = () => privateStats?.weight_lb || 170;
function moveCalories({ kind, duration_min, distance_mi, steps }) {
  const kg = weightLb() * 0.4536;
  if (duration_min) {
    let met = kind === 'run' ? 9.8 : 3.5;
    if (distance_mi && duration_min) {
      const mph = distance_mi / (duration_min / 60);
      met = kind === 'run' ? Math.max(6, mph * 1.6) : (mph > 3.8 ? 5 : mph > 3 ? 4.3 : 3.5);
    }
    return Math.round(met * kg * duration_min / 60);
  }
  const mi = distance_mi || (steps ? steps / (kind === 'run' ? 1600 : 2100) : 0);
  return Math.round(mi * weightLb() * (kind === 'run' ? 0.72 : 0.53));
}
function workoutCalories(category, duration_min) {
  if (!duration_min) return null;
  return Math.round((MET[category] || 5) * weightLb() * 0.4536 * duration_min / 60);
}

// ============ Boot ============
async function boot() {
  document.title = window.SQUADFIT_CONFIG?.appName || 'SquadFit';
  try {
    const minSplash = new Promise(r => setTimeout(r, 1200));
    api = await createBackend();
    const u = await api.init();
    await minSplash;
    if (u) { me = await api.me(); }
    if (me) await afterLogin(); else renderAuth();
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = `<div class="auth"><div class="logo-mark">SF</div><h1>Couldn't connect</h1><p class="sub">${esc(e.message)}</p><button class="btn primary block" onclick="location.reload()">Try again</button></div>`;
  }
}
// Phone step sync: an iPhone Shortcut opens the app with ?phonesteps=1234 (today's total from Apple Health)
(() => { try {
  const q = new URLSearchParams(location.search), raw = q.get('phonesteps'); const n = raw == null ? NaN : Math.round(parseFloat(String(raw).replace(/[^0-9.]/g, '')));
  if (n >= 0) { localStorage.setItem('squadfit-pending-phonesteps', JSON.stringify({ steps: n, day: q.get('day') || ymd(new Date()) })); history.replaceState(null, '', location.pathname); }
} catch { } })();
// Save the phone's own full-day step total for a day (replaces any earlier phone total for that day)
async function savePhoneSteps(day, steps, meters) {
  const old = (await api.list('activities', { userId: me.id, from: day, to: day })).filter(a => a.source === 'phone');
  if (old.length === 1 && old[0].steps === steps) return false;            // nothing new
  for (const a of old) await api.remove('activities', a.id);
  const distance_mi = +((meters ? meters / 1609.34 : steps * strideMiles('walk'))).toFixed(2);
  await api.insert('activities', { day, kind: 'walk', source: 'phone', steps, distance_mi, duration_min: null, calories: moveCalories({ kind: 'walk', distance_mi }) });
  return true;
}
async function syncPhoneSteps() {
  let p = null; try { p = JSON.parse(localStorage.getItem('squadfit-pending-phonesteps')); } catch { }
  if (p && p.steps >= 0) {
    try { await savePhoneSteps(p.day, p.steps); localStorage.removeItem('squadfit-pending-phonesteps'); toast(`Synced ${fmtInt(p.steps)} steps from your phone`); } catch (e) { console.warn(e); }
  }
  await syncHealthConnect();
}

// ---- Android app: read steps from Health Connect (Samsung Health / Google Fit data) ----
// The app loads this site from the web, so the Health plugin isn't pre-registered: call it straight through the native bridge
let healthProxy = null;
const nativeHealth = () => {
  const C = window.Capacitor;
  if (!C?.isNativePlatform?.()) return null;
  if (C.Plugins?.Health) return C.Plugins.Health;
  if (typeof C.nativePromise !== 'function') return null;
  return healthProxy ||= new Proxy({}, { get: (_, m) => (m === 'then' || typeof m !== 'string') ? undefined : (o) => C.nativePromise('Health', m, o || {}) });
};
// ---- Android app: the phone's own step chip (counts all day, even locked; ignores most car bumps) ----
const pluginProxies = {};
const nativePlugin = (name) => {
  const C = window.Capacitor;
  if (!C?.isNativePlatform?.()) return null;
  if (C.Plugins?.[name]) return C.Plugins[name];
  if (typeof C.nativePromise !== 'function') return null;
  return pluginProxies[name] ||= new Proxy({}, { get: (_, m) => (m === 'then' || typeof m !== 'string') ? undefined : (o) => C.nativePromise(name, m, o || {}) });
};
let chipState = null;   // { available, permission, running, lifetime, today, days } or null (web / older app)
async function chipStatus(fresh) {
  const C = nativePlugin('StepChip'); if (!C) return (chipState = null);
  // fresh: ask the chip for its count right now (newer app); falls back to the last saved count
  if (fresh) { try { return (chipState = await C.refresh()); } catch { } }
  try { return (chipState = await C.status()); } catch { return (chipState = null); }   // app installed before the chip update
}
async function ensureChip() {
  const st = await chipStatus(true);
  if (!st?.available || st.running) return st;
  try { chipState = await nativePlugin('StepChip').start(); } catch { }
  try { if (chipOn()) await nativePlugin('StepChip').setGoal({ goal: ladderTarget(today()) }); } catch { }   // widget's step ring
  reportCounts();
  // First time on: ask Samsung not to put SquadFit to sleep, so counting never stops
  if (chipOn() && chipState.batteryOk === false && !lsGet('squadfit-battery-asked')) {
    lsSet('squadfit-battery-asked', '1');
    try { await nativePlugin('StepChip').askBattery(); } catch { }
  }
  return chipState;
}
// Tell the phone how many meals / glasses of water are logged today, so reminders only nudge when needed
// Reminder times and words live here, so they can change without a new app install
const REMINDER_SLOTS = [
  { h: 10, m: 0, kind: 'meals', need: 1, title: 'What did you have for breakfast? 🍳', text: 'Tap to add it. A quick pick takes 2 seconds.' },
  { h: 13, m: 0, kind: 'meals', need: 2, title: 'What did you have for lunch? 🍛', text: 'Tap to add it to your food diary.' },
  { h: 16, m: 0, kind: 'challenge', need: 1, title: 'Today\'s challenge is waiting 💪', text: 'Just 10 minutes. Keep your streak going!' },
  { h: 19, m: 0, kind: 'meals', need: 3, title: 'What did you have for dinner? 🍽️', text: 'Tap to add it before you forget.' }
];
async function reportCounts() {
  const C = nativePlugin('StepChip'); if (!C || !me) return;
  try {
    const t = today();
    const [meals, water, wos] = await Promise.all([api.list('meals', { userId: me.id, from: t, to: t }), api.listWater({ from: t, to: t }), api.list('workouts', { userId: me.id, from: t, to: t })]);
    await C.setReminders({ meals: meals.length, water: water.find(w => w.user_id === me.id)?.glasses || 0, challenge: wos.some(w => w.category === 'Challenge' && String(w.notes || '').startsWith('dc:')) ? 1 : 0, slots: REMINDER_SLOTS });
  } catch { }
}
document.addEventListener('click', (e) => { if (e.target.closest?.('#cal-back')) { state.tab = 'today'; render(); } });
const chipOn = () => !!(chipState?.available && chipState.permission && chipState.running);

let lastHealthSync = 0;
// Today's (and this week's) phone steps: the step chip and Health Connect (Samsung Health / watch), whichever is higher each day
async function syncHealthConnect(force) {
  if (!me) return;
  if (!force && Date.now() - lastHealthSync < 60000) return;
  lastHealthSync = Date.now();
  const perDay = {}, dist = {};
  const st = await ensureChip();
  if (st?.days) for (const [d, v] of Object.entries(st.days)) perDay[d] = Math.max(perDay[d] || 0, Math.round(v || 0));
  const H = nativeHealth();
  if (H) {
    try {
      const av = await H.isAvailable();
      if (av?.available) {
        await H.requestAuthorization({ read: ['steps', 'distance'] });
        const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 6);
        const range = { startDate: start.toISOString(), endDate: new Date().toISOString(), bucket: 'day', aggregation: 'sum' };
        const { samples = [] } = await H.queryAggregated({ dataType: 'steps', ...range });
        for (const sm of samples) { const d = ymd(new Date(sm.startDate)); perDay[d] = Math.max(perDay[d] || 0, Math.round(sm.value || 0)); }
        try { for (const sm of (await H.queryAggregated({ dataType: 'distance', ...range })).samples || []) dist[ymd(new Date(sm.startDate))] = sm.value; } catch { }
      } else if (force && !chipOn()) toast('Health Connect isn\'t set up on this phone yet. See Me > Phone steps.');
    } catch (e) { console.warn('Health Connect', e); if (force && !chipOn()) toast('Couldn\'t read Health Connect. Check permissions in Me > Phone steps.'); }
  }
  try {
    const weekAgo = addDays(today(), -6);
    let changed = 0;
    for (const [day, steps] of Object.entries(perDay)) {
      if (!steps || day < weekAgo || day > today()) continue;
      if (await savePhoneSteps(day, steps, dist[day])) changed++;
    }
    for (const [day, mins] of Object.entries(st?.minutes || {})) {
      if (day < weekAgo || day > today()) continue;
      try { if (await saveAutoSessions(day, autoSessions(mins))) changed++; } catch (e) { console.warn('auto walks', e); }
    }
    if (chipOn() || Object.keys(perDay).length) { try { localStorage.setItem('squadfit-health-last', String(Date.now())); } catch { } }
    if (changed && document.querySelector('nav.tabs') && !document.querySelector('.sheet')) render();
  } catch (e) { console.warn('phone steps', e); }
}
// Keep today's steps fresh while the app is open, so the squad sees them as they happen
setInterval(() => { if (document.visibilityState === 'visible' && me) syncHealthConnect(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncHealthConnect(); });

async function afterLogin() {
  try { localStorage.setItem('squadfit-logged-in-before', '1'); } catch { }
  me = await api.me();
  if (!me) { await api.signOut(); renderAuth('join'); throw new Error('Your profile was not finished. Please join again with the same name and PIN.'); }
  state.viewUser = me.id;
  [, privateStats, goals] = await Promise.all([loadPeople(), api.getPrivate(), api.goalProgress()]);
  await syncPhoneSteps();
  render();
  // A walk was running when the phone closed the app: bring it straight back, still running
  try {
    const w = JSON.parse(localStorage.getItem('squadfit-live-' + me.id) || 'null');
    if (w?.running && w.day === today() && Date.now() - w.at < 6 * 3600e3) openLive();
  } catch { }
}
async function refreshGoals() { goals = await api.goalProgress(); }

// ============ Auth ============
// PIN boxes: plain number fields with dots, so iPhone/Android password managers don't autofill old PINs into them
const pinField = (name) => `<input name="${name}" class="pin" required type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" minlength="4" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-form-type="other" title="4 numbers">`;
const cleanPin = (v) => String(v || '').replace(/\D/g, '').slice(0, 4);
const slugName = (name) => name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
async function renderAuth(mode) {
  const appName = esc(window.SQUADFIT_CONFIG?.appName || 'SquadFit');
  // Which squad is this phone? Nothing about any squad shows until it has that squad's invite code
  const one = CFG.squadsEnabled === false;   // one squad: no codes, everyone on the login screen
  const code = one ? '' : lsGet(SQ_CODE);
  let sq = one ? { id: 'a' } : null;
  if (code) { try { sq = await api.squadByCode(code); } catch (e) { console.warn(e); sq = lsGet(SQ_ID) ? { id: lsGet(SQ_ID) } : null; } }
  if (!sq && !one) { lsSet(SQ_CODE, ''); lsSet(SQ_ID, ''); return renderSquadCode(code ? 'That squad code isn\'t valid anymore. Ask Rush for the new one.' : ''); }
  if (one) lsSet('squadfit-splash', squadBg('a') || 'none'); else rememberSquad(sq.id, code);
  const BG = squadBg(sq.id);
  let members = [];
  try { members = await api.publicMembers(code); } catch (e) { console.warn(e); }
  let seen = false; try { seen = localStorage.getItem('squadfit-logged-in-before') === '1'; } catch { }
  const SQUAD0 = squadCfg(sq.id).names || [];
  const anyLeft = SQUAD0.some(n => !members.some(m => m.username === slugName(n)));
  // First time on this phone and spots still open: start on Register
  if (!mode) mode = members.length && (seen || !anyLeft) ? 'login' : 'join';
  const SQUAD = SQUAD0;
  const taken = new Set(members.map(m => m.username));
  const available = SQUAD.filter(n => !taken.has(slugName(n)));
  const full = members.length >= 4 || !available.length;
  $('#app').innerHTML = `
  <div class="auth">
    ${BG ? `<div class="auth-hero" style="background-image:url('${esc(BG)}')"></div>` : `<div class="auth-hero plain"><div class="logo-mark">SF</div><div class="plain-name">${appName}</div></div>`}
    <div class="auth-body">
    ${DEMO ? `<div class="demo-banner">Test mode: everything is saved on this phone only until the database is connected.</div>` : ''}
    <div class="seg"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">Log in</button><button data-m="join" class="${mode === 'join' ? 'on' : ''}">Register</button></div>
    <form id="auth-form" autocomplete="off">
      ${mode === 'join' ? (full ? `<div class="empty">Everyone in the squad is registered. Tap Log in.</div>` : `
        <div class="eyebrow" style="margin-bottom:10px">Step 1 of 2 · Create your profile</div>
        <label class="field"><span>Your name</span><select name="display_name" required><option value="" selected disabled>Choose your name</option>${available.map(n => `<option>${esc(n)}</option>`).join('')}</select></label>
        <div class="grid2">
          <label class="field"><span>4-digit PIN</span>${pinField('pin')}</label>
          <label class="field"><span>Confirm PIN</span>${pinField('pin2')}</label>
        </div>
        <label class="field"><span>Your color</span><div class="colors">${COLORS.map((c, i) => `<button type="button" data-c="${c}" class="${i === 0 ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div></label>
        <div class="notice lock"><div><b>Your personal info is private.</b> Height, weight, age and gender are optional, and only you can ever see them. Your friends see your workouts, walks, food diary and calories, plus your weight goal as a % only.</div></div>
        <div class="err" id="auth-err"></div>
        <button class="btn primary block" type="submit">Next</button>`) : (members.length ? `
        <label class="field"><span>Who are you?</span></label>
        <div class="who">${members.map(m => { const op = ownPic(m); return `<button type="button" class="who-tile" data-un="${esc(m.username)}" style="${op ? `background-image:url('${esc(op.src)}')` : `background:${esc(m.color || '#555')}`}">${op ? '' : `<em>${esc(initials(m.display_name))}</em>`}<span>${esc(m.display_name)}</span></button>`; }).join('')}</div>
        <label class="field"><span>PIN</span>${pinField('pin')}</label>
        <div class="err" id="auth-err"></div>
        <button class="btn primary block" type="submit">Log in</button>
        <p class="center small muted" style="margin-top:14px"><a href="#" id="forgot-pin" style="color:var(--lav);font-weight:600">Forgot your PIN?</a>${anyLeft ? ` · Don't see your name? <a href="#" id="go-reg" style="color:var(--accent);font-weight:700">Register first</a>` : ''}</p>` : `<div class="empty">No one has registered yet. Tap "Register" to be first.</div>`)}
    </form>
    ${one ? '' : `<p class="center small muted" style="margin-top:18px"><a href="#" id="other-squad" style="color:var(--muted)">In a different squad? Enter its code</a></p>`}
    </div>
  </div>`;
  if ($('#other-squad')) $('#other-squad').onclick = (e) => { e.preventDefault(); lsSet(SQ_CODE, ''); lsSet(SQ_ID, ''); renderSquadCode(''); };
  $$('.seg button').forEach(b => b.onclick = () => renderAuth(b.dataset.m));
  $('#go-reg') && ($('#go-reg').onclick = (e) => { e.preventDefault(); renderAuth('join'); });
  $('#forgot-pin') && ($('#forgot-pin').onclick = (e) => { e.preventDefault(); openSheet(`<h3>Forgot your PIN?</h3>
    <p class="small" style="margin-top:0">No problem, and no email needed.</p>
    <ol class="small" style="line-height:1.7;padding-left:20px">
      <li>Message <b>${esc(CFG.adminName || 'Rush')}</b> (the squad admin) and ask for a PIN reset.</li>
      <li>She'll give you a <b>temporary PIN</b>.</li>
      <li>Log in with it, then go to <b>Me > Change PIN</b> and pick a new one.</li>
    </ol>
    <p class="muted small">Your workouts, walks and food diary are kept. Only the PIN changes.</p>
    <button class="btn primary block" id="fp-ok">Got it</button>`, (sh) => $('#fp-ok', sh).onclick = closeSheet); });
  let color = COLORS[0], picked = null;
  $$('.colors button').forEach(b => b.onclick = () => { $$('.colors button').forEach(x => x.classList.remove('on')); b.classList.add('on'); color = b.dataset.c; });
  $$('.who-tile').forEach(c => c.onclick = () => { $$('.who-tile').forEach(x => x.classList.remove('on')); c.classList.add('on'); picked = c.dataset.un; $('[name=pin]').focus(); });
  $('#auth-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const err = $('#auth-err'); if (!err) return; err.textContent = '';
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (mode === 'join') {
        if (!f.display_name) throw new Error('Choose your name.');
        const display_name = f.display_name.trim().replace(/\s+/g, ' ');
        const username = slugName(display_name);
        if (username.length < 2) throw new Error('Please use a name with at least 2 letters.');
        f.pin = cleanPin(f.pin); f.pin2 = cleanPin(f.pin2);
        if (f.pin.length !== 4) throw new Error('Your PIN must be exactly 4 numbers.');
        if (f.pin !== f.pin2) { e.target.pin.value = ''; e.target.pin2.value = ''; e.target.pin.focus(); throw new Error("The two PIN boxes didn't match. Type the same 4 numbers in both."); }
        if (members.some(m => m.username === username)) throw new Error(`${display_name} is already registered. Tap Log in instead.`);
        await api.signUp({ username, pin: f.pin, display_name, color, code });
        await afterLogin();
        openPrivateSheet(true);
      } else {
        if (!picked) throw new Error('Tap your picture first.');
        f.pin = cleanPin(f.pin);
        if (f.pin.length !== 4) throw new Error('Your PIN is 4 numbers.');
        await api.signIn(picked, f.pin);
        await afterLogin();
      }
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
  };
}

// First screen on a new phone: no squad photos or names until the squad's code is entered (or the invite link was used)
function renderSquadCode(msg) {
  const appName = esc(window.SQUADFIT_CONFIG?.appName || 'SquadFit');
  $('#app').innerHTML = `
  <div class="auth">
    <div class="auth-hero plain"><div class="logo-mark">SF</div><div class="plain-name">${appName}</div></div>
    <div class="auth-body">
      <h2 style="margin:0 0 6px">Welcome! 💜</h2>
      <p class="small muted" style="margin-top:0">Enter your squad code from ${esc(CFG.adminName || 'Rush')}'s invite. You only need to do this once on this phone.</p>
      <form id="code-form" autocomplete="off">
        <label class="field"><span>Squad code</span><input name="code" required autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="e.g. glow1234"></label>
        <div class="err" id="code-err">${esc(msg || '')}</div>
        <button class="btn primary block" type="submit">Continue</button>
      </form>
    </div>
  </div>`;
  $('#code-form').onsubmit = async (e) => {
    e.preventDefault();
    const c = e.target.code.value.trim().toLowerCase(), btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      const found = await api.squadByCode(c);
      if (!found) throw new Error('That code didn\'t work. Check it with ' + (CFG.adminName || 'Rush') + '.');
      rememberSquad(found.id, c); renderAuth();
    } catch (ex) { $('#code-err').textContent = ex.message; btn.disabled = false; }
  };
}

// ============ Shell ============
const ICONS = { today: ic('home', 24), daily: ic('check', 24), workouts: ic('dumbbell', 24), calendar: ic('calendar', 24), track: ic('plus', 26, { sw: 2.5 }), food: ic('utensils', 24), me: ic('user', 24) };
function render() {
  const tabs = [['today', 'Today'], ['daily', 'Daily'], ['track', ''], ['workouts', 'Workouts'], ['food', 'Food'], ['me', 'Me']];
  $('#app').innerHTML = `<div id="main"></div>
  <nav class="tabs">${tabs.map(([k, l]) => k === 'track'
    ? `<button data-tab="track" class="${state.tab === k ? 'on' : ''}" aria-label="Log"><div class="plus">${ICONS.track}</div></button>`
    : `<button data-tab="${k}" class="${state.tab === k ? 'on' : ''}">${ICONS[k]}${l}</button>`).join('')}</nav>`;
  $$('nav.tabs button').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; render(); });
  ({ today: renderToday, daily: renderDaily, workouts: renderWorkouts, calendar: renderCalendar, track: renderTrack, food: renderFood, me: renderMe })[state.tab]();
}
const demoBanner = () => '';
// Private progress: someone else's private walks, food, workouts etc. are never shown (the database won't send them)
const hiddenFor = (p) => !!p && !!p.private_progress && !isMe(p.id);
function privateCard(p, what) {
  return `<div class="card center" style="padding:28px 18px">
    <div style="font-size:34px;margin-bottom:6px">🔒</div>
    <h3 style="margin:0 0 6px">${esc(p.display_name)} keeps ${what} private</h3>
    <p class="small muted" style="margin:0">You can still see where she ranks on the leaderboard on Today.</p>
  </div>`;
}
function peopleChips(onPick) {
  return `<div class="chips">${profiles.map(p => `<div class="chip ${state.viewUser === p.id ? 'on' : ''}" data-u="${p.id}">${avatar(p, 'sm')}${isMe(p.id) ? 'Me' : esc(p.display_name)}</div>`).join('')}</div>`;
}
function bindChips(rerender) { $$('.chip[data-u]').forEach(c => c.onclick = () => { state.viewUser = c.dataset.u; rerender(); }); }

// ============ Data helpers ============
async function loadRange(from, to, userId) {
  const [acts, wos, meals] = await Promise.all([
    api.list('activities', { from, to, userId }), api.list('workouts', { from, to, userId }), api.list('meals', { from, to, userId })]);
  return { acts, wos, meals };
}
function streak(userId, acts, wos) {
  const days = new Set([...acts, ...wos].filter(r => r.user_id === userId).map(r => r.day));
  let d = today(); if (!days.has(d)) d = addDays(d, -1);
  let n = 0; while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
const ALLDAY_FROM = '2026-11-23';   // the day all-day step counting started
function dayTotals(userId, day, data) {
  const all = data.acts.filter(r => r.user_id === userId && r.day === day);
  const w = data.wos.filter(r => r.user_id === userId && r.day === day);
  const phone = all.filter(r => r.source === 'phone'), a = all.filter(r => r.source !== 'phone');
  const sum = (arr, k) => arr.reduce((s, r) => s + (+r[k] || 0), 0);
  // The phone's own count already includes walks it spotted (auto) or tracked in the app, so take whichever is bigger.
  // From the all-day step chip onward, manual entries are steps done WITHOUT the phone (e.g. watch only), so they add on top.
  const addManual = day >= ALLDAY_FROM, man = addManual ? a.filter(r => r.source === 'manual') : [], onPhone = addManual ? a.filter(r => r.source !== 'manual') : a;
  const steps = Math.max(sum(phone, 'steps'), sum(onPhone, 'steps')) + sum(man, 'steps');
  const miles = Math.max(sum(phone, 'distance_mi'), sum(onPhone, 'distance_mi')) + sum(man, 'distance_mi');
  const moveCal = Math.max(sum(phone, 'calories'), sum(onPhone, 'calories')) + sum(man, 'calories');
  return {
    steps,
    miles,
    cal: moveCal + sum(w, 'calories'),
    workouts: w.length,
    mins: [...a, ...w].reduce((s, r) => s + (+r.duration_min || 0), 0)
  };
}

// ============ TODAY ============
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
function sparkline(vals, color) {
  const max = Math.max(1, ...vals), w = 120, h = 34;
  const pts = vals.map((v, i) => [i * (w / Math.max(1, vals.length - 1)), h - 4 - (v / max) * (h - 8)]);
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" preserveAspectRatio="none"><path d="${smoothPath(pts)}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
}
const rankBadge = (i) => `<span class="rank r${i + 1}">${i + 1}</span>`;

async function renderToday() {
  const main = $('#main');
  const t = today();
  const data = await loadRange(addDays(t, -60), t);
  const water = await api.listWater({ from: t, to: t });
  const mine = dayTotals(me.id, t, data);
  const myWater = water.find(w => w.user_id === me.id)?.glasses || 0;
  const weekSteps = (id) => Array.from({ length: 7 }, (_, i) => dayTotals(id, addDays(t, -i), data).steps).reduce((a, b) => a + b, 0);
  const pr = profiles.some(hiddenFor) ? (await api.privateRanks?.(t) || []).filter(r => !mySquads || r.squad_id === state.squad) : [];
  const prOf = (id) => pr.find(r => r.user_id === id);
  const ranked = profiles.filter(p => !hiddenFor(p)).sort((a, b) => weekSteps(b.id) - weekSteps(a.id));
  profiles.filter(hiddenFor).map(p => [p, prOf(p.id)?.week_rank || profiles.length]).sort((a, b) => a[1] - b[1]).forEach(([p, r]) => ranked.splice(Math.min(r - 1, ranked.length), 0, p));
  const todaySorted = [...profiles].sort((a, b) => (hiddenFor(b) ? -1 : dayTotals(b.id, t, data).steps) - (hiddenFor(a) ? -1 : dayTotals(a.id, t, data).steps));
  const topToday = todaySorted.find(p => !hiddenFor(p) && dayTotals(p.id, t, data).steps > 0);
  const maxToday = Math.max(1, ...profiles.filter(p => !hiddenFor(p)).map(p => dayTotals(p.id, t, data).steps));
  const hour = new Date().getHours();
  const goal = ladderTarget(t), pct = Math.min(1, mine.steps / goal), C = 2 * Math.PI * 52;
  const daily = dailyItems(t, data), left = daily.filter(x => !x.done);

  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="row between" style="margin-bottom:10px"><div class="wordmark">Squad<span>Fit</span></div>
      <button class="btn sm ghost" id="go-cal">${ic('calendar', 16)} Calendar</button></div>
    ${squadSwitch()}
    <div class="row" style="gap:12px;margin:4px 0 14px">${avatar(me)}<div><div class="muted small">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
      <h1 style="margin:0;font-size:24px">${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}, ${esc(me.display_name)}</h1></div></div>

    <div class="card deep sumcard">
      <div class="ring big"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="11"/>
        <circle cx="60" cy="60" r="52" fill="none" stroke="#ff2fa6" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" transform="rotate(-90 60 60)"/></svg>
        <div class="mid"><b>${fmtInt(mine.steps)}</b><span>of ${fmtInt(goal)}</span></div></div>
      <ul class="sumlist">
        <li><b>${fmtInt(mine.cal)}</b><small>calories</small></li>
        <li><b>${mine.mins >= 60 ? Math.floor(mine.mins / 60) + 'h ' + Math.round(mine.mins % 60) + 'm' : fmtInt(mine.mins) + ' min'}</b><small>active</small></li>
        <li><b>${myWater} 💧</b><small>glasses</small></li>
      </ul>
    </div>

    <button class="dailylink ${left.length ? '' : 'done'}" id="go-daily">
      ${tile(left.length ? 'check' : 'trophy', 'purple', 22)}
      <span class="grow"><b>${left.length ? `Today's challenge · ${daily.length - left.length} of ${daily.length}` : 'Today\'s challenge done! 🎉'}</b>
        <small>${left.length ? 'Next up: ' + esc(left[0].short) : 'Come back tomorrow to keep your streak'}</small></span>
      ${ic('chevR', 18)}
    </button>

    <div class="quick">
      <button id="q-meal">${tile('utensils', 'gold', 20)}<span>Log meal</span></button>
      <button id="q-workout">${tile('dumbbell', 'purple', 20)}<span>Workouts</span></button>
      <button id="q-live">${tile('shoe', 'pink', 20)}<span>Steps</span></button>
      <button id="q-water">${tile('droplet', 'blue', 20)}<span>Water <em>${myWater}</em></span></button>
    </div>

    <div class="section-title">Squad today</div>
    <div class="card">
      ${todaySorted.map(p => { if (hiddenFor(p)) { const r = prOf(p.id); const lead = r?.today_rank === 1 && r.moved_today;
          return `<div class="person sq" data-u="${p.id}">${avatar(p)}<div class="grow"><div class="row between"><span class="name">${esc(p.display_name)} ${lead ? '👑' : ''}</span><span class="small muted">🔒 Private</span></div></div></div>`; }
        const d = dayTotals(p.id, t, data); const s = streak(p.id, data.acts, data.wos);
        return `<div class="person sq" data-u="${p.id}">${avatar(p)}<div class="grow">
          <div class="row between"><span class="name">${esc(p.display_name)}${isMe(p.id) ? ' <span class="muted small">(you)</span>' : ''} ${topToday?.id === p.id ? '👑' : ''}${s > 1 ? ` <span class="pill">${ic('flame', 11)} ${s}</span>` : ''}</span><b>${fmtInt(d.steps)}</b></div>
          <div class="bar"><i style="width:${Math.round(d.steps / maxToday * 100)}%"></i></div></div></div>`; }).join('')}
      <div class="muted small center" style="margin-top:6px">Tap a friend to see her calendar</div>
    </div>

    <div class="section-title">This week's steps</div>
    <div class="card">
      ${ranked.map((p, i) => `<div class="lb">${rankBadge(i)}${avatar(p, 'sm')}<div class="grow">${esc(p.display_name)}</div>${hiddenFor(p) ? `<span class="small muted">${i === 0 && prOf(p.id)?.moved_week ? '👑 Leading · ' : ''}🔒 Private</span>` : `<b>${fmtInt(weekSteps(p.id))}</b>`}</div>`).join('')}
    </div>
  </div>`;
  $('#go-cal').onclick = () => { state.viewUser = me.id; state.tab = 'calendar'; render(); };
  $('#go-daily').onclick = () => { state.tab = 'daily'; render(); };
  $('#q-live').onclick = () => { state.tab = 'track'; state.trackMode = 'move'; render(); };
  $('#q-workout').onclick = () => { state.tab = 'workouts'; render(); };
  $('#q-meal').onclick = () => { state.viewUser = me.id; state.foodDay = t; state.tab = 'food'; render(); openMealSheet(t); };
  $('#q-water').onclick = async () => { await api.setWater(t, myWater + 1); reportCounts(); toast(`${myWater + 1} glass${myWater ? 'es' : ''} of water today`); renderToday(); };
  $$('.person[data-u]').forEach(el => el.onclick = () => { state.viewUser = el.dataset.u; state.tab = 'calendar'; render(); });
}

// ============ DAILY: today's checklist (steps + challenge of the day + workout on Tue–Thu) ============
// Squats and core take turns each day; the move and video change as the weeks go on
const SQUAT_MOVES = [['basic squats', '1kaL8EdaUdE'], ['sumo squats', 'zKYeQnN31u4'], ['pulse squats', '64Y98mkzAWk'], ['jump squats', '1kaL8EdaUdE']];
const CORE_MOVES = [['Beginner abs', '1f8yoFFdkcY', 'Pamela Reif'], ['Plank variations', 'Ew3X6_xoJQ8', '10 plank moves'], ['Lower abs', '54x6yjnzLms', 'Pamela Reif'], ['Deep core', 'T02SY6MT2gk', 'Chloe Ting']];
const WORKOUT_DAY = { 2: 'strength', 3: 'cardio', 4: 'lower' };   // Tue, Wed, Thu
const isDc = (w) => w.category === 'Challenge' && noteKey(w).startsWith('dc:');
function challengeFor(n) {   // n = 1, 2, 3… (one per day you do it)
  const round = Math.floor((n - 1) / 30) + 1, d = ((n - 1) % 30) + 1, kind = d % 2 ? 'squat' : 'core', k = Math.ceil(d / 2), phase = Math.min(3, Math.floor((k - 1) / 4));
  if (kind === 'squat') { const [move, vid] = SQUAT_MOVES[phase], reps = 20 + 5 * (k - 1) + 10 * (round - 1);
    return { n, d, round, kind, vid, title: `${reps} ${move}`, short: `${reps} ${move}`, sub: `Squat day ${k} of 15 · or follow the 10-min video`, reps }; }
  const [move, vid, by] = CORE_MOVES[phase], secs = 20 + 5 * (k - 1) + 10 * (round - 1);
  return { n, d, round, kind, vid, title: `Core: ${move} (10 min)`, short: `${move} core video`, sub: `Core day ${k} of 15 · then hold a ${secs}-sec plank`, secs, by };
}
function dailyItems(day, data, uid = me.id) {
  const wos = data.wos.filter(w => w.user_id === uid);
  const dcRows = wos.filter(isDc), doneToday = dcRows.find(w => w.day === day);
  const ch = challengeFor(doneToday ? +noteKey(doneToday).split(':')[1] || dcRows.length : dcRows.filter(w => w.day < day).length + 1);
  const steps = dayTotals(uid, day, data).steps, target = ladderTarget(day);
  const items = [
    { key: 'steps', done: steps >= target, title: `Walk ${fmtInt(target)} steps`, short: `${fmtInt(Math.max(0, target - steps))} more steps`, sub: `${fmtInt(steps)} / ${fmtInt(target)} · counts by itself`, pct: Math.min(1, steps / target), color: 'pink', icon: 'shoe' },
    { key: 'challenge', done: !!doneToday, title: ch.title, short: ch.short, sub: ch.sub, ch, color: 'gold', icon: 'zap' }
  ];
  const wk = WORKOUT_DAY[new Date(day + 'T12:00:00').getDay()];
  if (wk) { const p = PROGRAM.find(x => x.key === wk); const done = wos.some(w => isProg(w) && w.day === day);
    items.push({ key: 'workout', done, title: `Workout: ${p.title}`, short: `${p.title} workout`, sub: done ? 'Done · great work!' : `Workout day · ${p.sub}`, prog: p, color: 'purple', icon: 'dumbbell' }); }
  return items;
}
function dailyStreak(t, data) {
  const ok = (d) => dailyItems(d, data).every(x => x.done);
  let s = ok(t) ? 1 : 0;
  for (let i = 1; i < 60; i++) { if (ok(addDays(t, -i))) s++; else break; }
  return s;
}
const FEATURED = ['star', 'diamond', 'princess', 'blossom', 'golden', 'limitless', 'butterfly', 'fearless', 'sparkle', 'rhythm'];
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  box.innerHTML = Array.from({ length: 44 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#ff2fa6', '#a855f7', '#ffd76a', '#4ade80', '#60a5fa'][i % 5]};animation-delay:${Math.random() * 0.4}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
  document.body.append(box); setTimeout(() => box.remove(), 2800);
}

async function renderDaily() {
  const main = $('#main'), t = today();
  const data = await loadRange(addDays(t, -60), t);
  const items = dailyItems(t, data), done = items.filter(x => x.done).length, all = done === items.length;
  const streakN = dailyStreak(t, data);
  const feat = STEP_CHALLENGES.find(c => c.key === FEATURED[weekIndex(t) % FEATURED.length]);
  const fs = stepChallengeStatus(feat, me.id, t, data);
  const squadFeat = profiles.filter(p => !hiddenFor(p)).map(p => ({ p, s: stepChallengeStatus(feat, p.id, t, data) }));
  const leader = [...squadFeat].sort((a, b) => b.s.pct - a.s.pct)[0];
  const badges = STEP_CHALLENGES.filter(c => c.key !== 'sister' && stepChallengeStatus(c, me.id, t, data).done);
  const dcCount = data.wos.filter(w => w.user_id === me.id && isDc(w)).length;
  if (streakN >= 7) badges.unshift({ emoji: '🔥', title: `${streakN}-day streak` });
  if (dcCount >= 30) badges.unshift({ emoji: '🏆', title: '30-day challenge' });
  const deg = Math.round(done / items.length * 360);

  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="row between" style="align-items:flex-end;margin-bottom:14px">
      <div><div class="muted small">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</div><h1 style="margin:2px 0 0;font-size:25px">Today's challenge</h1></div>
      <span class="streak">${ic('flame', 15)} ${streakN ? streakN + '-day streak' : 'Start a streak'}</span></div>

    <div class="card progcard"><div class="pring" style="background:conic-gradient(#ff2fa6 0deg ${deg}deg, #3a2658 ${deg}deg 360deg)"><span>${done}/${items.length}</span></div>
      <div><b>${all ? 'All done today! 🎉' : `${items.length - done} left for today`}</b><div class="muted small">${all ? 'Your streak is safe. See you tomorrow!' : 'Tick them all to keep your streak going.'}</div></div></div>

    <div class="tasks">${items.map(x => `<div class="task ${x.done ? 'done' : ''} c-${x.color}">
      <span class="ticon">${ic(x.done ? 'check' : x.icon, 22, x.done ? { sw: 3 } : {})}</span>
      <div class="grow"><b>${esc(x.title)}</b>${x.pct != null && !x.done ? `<div class="bar"><i style="width:${Math.round(x.pct * 100)}%"></i></div>` : ''}<small>${esc(x.sub)}</small></div>
      ${x.done ? '' : x.key === 'challenge' ? `<div class="tbtns"><button class="btn sm ghost" data-dvid="${x.ch.vid}" aria-label="Watch the video">${ic('play', 14)}</button><button class="btn sm primary" id="dc-done">Done</button></div>`
        : x.key === 'workout' ? `<button class="btn sm purple" id="dw-go">${ic('play', 14)} Watch</button>` : ''}
    </div>`).join('')}</div>

    <div class="section-title">This week's big challenge</div>
    <div class="card bigch">
      <div class="row" style="gap:12px"><span class="emo">${feat.emoji}</span><div><b>${esc(feat.title)}</b><div class="small">${esc(feat.goal)} · whole squad</div></div></div>
      ${fs.done ? '<div class="small" style="margin-top:10px"><b>You did it! 🏅 It\'s now one of your badges.</b></div>' : `<div class="bar gold"><i style="width:${Math.round(fs.pct * 100)}%"></i></div><div class="small">${esc(fs.txt)}</div>`}
      ${leader && leader.s.pct > 0 ? `<div class="row" style="gap:8px;margin-top:8px">${avatar(leader.p, 'sm')}<span class="small">${isMe(leader.p.id) ? 'You\'re' : esc(leader.p.display_name) + ' is'} leading${squadFeat.filter(x => x.s.done).length ? ` · ${squadFeat.filter(x => x.s.done).length} done` : ''}</span></div>` : ''}
      ${feat.key === 'rhythm' && !fs.done ? `<button class="btn sm" data-sc="rhythm" style="margin-top:10px">💃 I did it</button>` : ''}
      ${feat.key === 'sparkle' && !fs.done ? `<button class="btn sm" data-sc="sparkle" style="margin-top:10px">🌟 Scenic walk today</button>` : ''}
      <div class="muted small" style="margin-top:8px">A new one every Monday.</div>
    </div>

    <div class="section-title">Your badges</div>
    ${badges.length ? `<div class="badges">${badges.map(b => `<div class="badge"><span>${b.emoji}</span><small>${esc(b.title)}</small></div>`).join('')}</div>`
      : '<div class="card muted small">Finish a big challenge or a 7-day streak to earn your first badge 🏅</div>'}
  </div>`;

  const ch = items.find(x => x.key === 'challenge')?.ch;
  $$('[data-dvid]').forEach(b => b.onclick = () => openVideoOnly(b.dataset.dvid));
  $('#dc-done') && ($('#dc-done').onclick = async (e) => {
    e.target.disabled = true;
    try {
      await api.insert('workouts', { day: t, category: 'Challenge', exercise: ch.kind === 'squat' ? 'Squat challenge' : 'Core challenge', reps: ch.reps || null, duration_min: 10, notes: `dc:${ch.n}:${ch.kind}` });
      reportCounts(); afterDailyTick(t);
    } catch (ex) { toast(ex.message); e.target.disabled = false; }
  });
  $('#dw-go') && ($('#dw-go').onclick = () => openWorkoutPicker(items.find(x => x.key === 'workout').prog, data));
  $$('[data-sc]').forEach(b => b.onclick = async () => {
    const c = STEP_CHALLENGES.find(x => x.key === b.dataset.sc); b.disabled = true;
    try { await api.insert('workouts', { day: t, category: 'Challenge', exercise: c.title, notes: 'sc:' + c.key }); toast(c.key === 'rhythm' ? 'Rhythm & Steps done! 💃' : 'Scenic walk noted 🌟'); renderDaily(); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
}
// After ticking something on the Daily list: celebrate if that finished the day
async function afterDailyTick(t) {
  const data = await loadRange(addDays(t, -60), t);
  const its = dailyItems(t, data);
  if (its.every(x => x.done)) { confetti(); toast('All done today! 🎉 Streak saved'); }
  else toast('Nice! ' + its.filter(x => !x.done).length + ' left for today 💪');
  if (state.tab === 'daily') renderDaily(); else if (state.tab === 'workouts') renderWorkouts();
}
function openWorkoutPicker(p, data) {
  const mon = weekMonday(today()), mine = data.wos.filter(w => w.user_id === me.id);
  const last = mine.filter(w => isProg(w) && noteKey(w).startsWith('prog:' + p.key) && w.weight).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  openSheet(`<h3>${esc(p.title)}</h3><p class="muted small" style="margin-top:0">Pick one video. It ticks itself off when it ends. Desk day? The last two are seated.</p>
    <div class="vlist">${p.videos.concat(SEATED.videos.slice(0, 2).map(v => ({ ...v, seated: 1 }))).map(v => `<button class="vrow" data-pick="${v.id}" ${v.seated ? 'data-seated="1"' : ''}><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy"><span class="grow"><b>${esc(v.title)}</b><small>${esc(v.by)} · ${v.min} min</small></span>${ic('play', 18)}</button>`).join('')}</div>`, (sh) => {
    $$('[data-pick]', sh).forEach(b => b.onclick = () => openWorkoutVideo(b.dataset.seated ? SEATED : p, b.dataset.pick, last, false));
  });
}

// ============ WORKOUTS: video library + this week's 3 workouts (Tue–Thu) ============
const EXTRAS = [
  { id: '1kaL8EdaUdE', title: '10 Minute Squat Challenge', by: '10 squat moves', min: 10 },
  { id: 'zKYeQnN31u4', title: '10 Minute Squat Workout', by: '10 squat moves', min: 10 },
  { id: '1f8yoFFdkcY', title: '10 Min Beginner Abs', by: 'Pamela Reif', min: 10 },
  { id: 'Ew3X6_xoJQ8', title: '10 Min Plank Challenge', by: '10 plank moves', min: 10 },
  { id: '54x6yjnzLms', title: '10 Min Lower Abs', by: 'Pamela Reif', min: 10 },
  { id: 'tNaoARG9E8w', title: '15 Min Jump Rope HIIT', by: 'MadFit', min: 15 }
];
async function renderWorkouts() {
  const main = $('#main'), t = today(), mon = weekMonday(t);
  const data = await loadRange(addDays(t, -60), t);
  const mine = data.wos.filter(w => w.user_id === me.id);
  const doneWeek = (key) => mine.find(w => isProg(w) && noteKey(w).startsWith('prog:' + key) && w.day >= mon);
  const lastProg = (key) => mine.filter(w => isProg(w) && noteKey(w).startsWith('prog:' + key) && w.weight).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const n = PROGRAM.filter(p => doneWeek(p.key)).length, dow = new Date(t + 'T12:00:00').getDay();
  const days = [[2, 'Tue', 'strength'], [3, 'Wed', 'cardio'], [4, 'Thu', 'lower']];
  const card = (v, prog) => `<button class="vid" ${prog ? `data-prog="${prog}"` : 'data-x="1"'} data-vid="${v.id}"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy"><span class="play">${ic('play', 18)}</span><span class="mins">${v.min} min</span><b>${esc(v.title)}</b><small>${esc(v.by)}</small></button>`;
  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="muted small">Tue · Wed · Thu</div><h1 style="margin:2px 0 14px">Workouts</h1>
    <div class="card">
      <div class="row between"><b>This week</b><span class="small" style="color:#d6c2ff;font-weight:700">${n} of 3 done</span></div>
      <div class="wkdays">${days.map(([d, l, k]) => { const p = PROGRAM.find(x => x.key === k), ok = doneWeek(k);
        return `<div class="wkd ${ok ? 'ok' : ''} ${dow === d ? 'now' : ''}"><small>${l}${dow === d ? ' · today' : ''}</small><b>${({ strength: 'Strength', cardio: 'Cardio', lower: 'Legs & core' })[k]}${ok ? ' ✓' : ''}</b></div>`; }).join('')}</div>
    </div>
    ${PROGRAM.map(p => { const last = lastProg(p.key), ok = doneWeek(p.key), sug = last ? (last.day >= mon ? +last.weight : +last.weight + (+last.weight >= 15 ? 5 : 2.5)) : null;
      return `<div class="vsec"><div class="row between"><h3>${esc(p.title)}${ok ? ' <span class="okay">' + ic('check', 12, { sw: 3 }) + '</span>' : ''}</h3><span class="muted small">${esc(p.sub.split(' · ')[0])}</span></div>
        ${p.weights ? `<div class="wchip">${ic('activity', 15)} ${last ? `Last time <b>${fmt1(last.weight)} lb</b>${ok ? '' : ` · try <b>${fmt1(sug)} lb</b> this week`}` : 'Log your weight after; next week we\'ll suggest a little heavier'}</div>` : ''}
        <div class="vids">${p.videos.map(v => card(v, p.key)).join('')}</div></div>`; }).join('')}
    <div class="vsec"><div class="row between"><h3>${esc(SEATED.title)}</h3><span class="muted small">For desk days</span></div>
      <div class="small muted" style="margin-top:4px">Sit most of the day? These count as a workout too.</div>
      <div class="vids">${SEATED.videos.map(v => card(v, 'seated')).join('')}</div></div>
    <div class="vsec"><div class="row between"><h3>Challenge extras</h3><span class="muted small">Squats, core, skipping</span></div>
      <div class="vids">${EXTRAS.map(v => card(v)).join('')}</div></div>
  </div>`;
  $$('[data-prog]').forEach(b => b.onclick = () => { const p = b.dataset.prog === 'seated' ? SEATED : PROGRAM.find(x => x.key === b.dataset.prog); openWorkoutVideo(p, b.dataset.vid, lastProg(p.key), doneWeek(p.key)); });
  $$('[data-x]').forEach(b => b.onclick = () => openVideoOnly(b.dataset.vid));
}

// ============ CALENDAR ============
function ringSvg(w, m, f) {
  const ring = (r, c, on) => `<circle cx="20" cy="20" r="${r}" fill="none" stroke="${c}" stroke-width="4" opacity="${on ? 1 : 0.09}"/>`;
  return `<svg viewBox="0 0 40 40">${ring(16, 'var(--workout)', w)}${ring(10.5, 'var(--move)', m)}${ring(5, 'var(--food)', f)}</svg>`;
}
async function renderCalendar() {
  const main = $('#main');
  const [y, mo] = state.calMonth.split('-').map(Number);
  const first = new Date(y, mo - 1, 1), daysIn = new Date(y, mo, 0).getDate();
  const from = ymd(first), to = ymd(new Date(y, mo - 1, daysIn));
  const uidv = state.viewUser;
  if (hiddenFor(byId(uidv))) {
    main.innerHTML = `<div class="screen">${demoBanner()}<div class="topbar"><button class="btn sm ghost" id="cal-back">${ic('arrow-left', 16)} Today</button><h1>Calendar</h1></div>${peopleChips()}${privateCard(byId(uidv), 'her walks and workouts')}</div>`;
    bindChips(renderCalendar); return;
  }
  const data = await loadRange(from, to, uidv);
  const has = (arr, d) => arr.some(r => r.day === d);
  const person = byId(uidv);
  const workoutDays = new Set(data.wos.map(r => r.day)).size;
  let cells = '';
  for (let i = 0; i < first.getDay(); i++) cells += '<div></div>';
  for (let d = 1; d <= daysIn; d++) {
    const ds = `${state.calMonth}-${String(d).padStart(2, '0')}`;
    cells += `<button class="day ${ds === today() ? 'today' : ''}" data-d="${ds}"><span class="n">${d}</span>${ringSvg(has(data.wos, ds), has(data.acts, ds), has(data.meals, ds))}</button>`;
  }
  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="topbar"><button class="btn sm ghost" id="cal-back">${ic('arrow-left', 16)} Today</button><h1>Calendar</h1></div>
    ${peopleChips()}
    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <button class="icon-btn" id="prev">${ic('chevL', 18)}</button>
        <b>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</b>
        <button class="icon-btn" id="next">${ic('chevR', 18)}</button>
      </div>
      <div class="cal-head">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<div>${x}</div>`).join('')}</div>
      <div class="cal">${cells}</div>
      <div class="legend"><span><i style="background:var(--workout)"></i>Workout</span><span><i style="background:var(--move)"></i>Walk/run</span><span><i style="background:var(--food)"></i>Food logged</span></div>
    </div>
    <div class="card center"><b>${esc(isMe(uidv) ? 'You' : person?.display_name)}</b> <span class="muted">worked out ${workoutDays} day${workoutDays === 1 ? '' : 's'} this month</span></div>
  </div>`;
  bindChips(renderCalendar);
  const shift = (n) => { const d = new Date(y, mo - 1 + n, 1); state.calMonth = ymd(d).slice(0, 7); renderCalendar(); };
  $('#prev').onclick = () => shift(-1); $('#next').onclick = () => shift(1);
  $$('.cal .day').forEach(b => b.onclick = () => openDaySheet(uidv, b.dataset.d));
}

async function openDaySheet(userId, day) {
  const data = await loadRange(day, day, userId);
  const water = (await api.listWater({ from: day, to: day })).find(w => w.user_id === userId)?.glasses || 0;
  const person = byId(userId), mineView = isMe(userId);
  const canCopy = data.wos.length && !(mineView && day === today());
  const photos = await Promise.all(data.meals.map(m => api.photoUrl(m.photo_path)));
  openSheet(`
    <h3>${esc(mineView ? 'Your' : person.display_name + "'s")} ${esc(prettyDay(day).toLowerCase() === 'today' ? 'day today' : prettyDay(day))}</h3>
    <div class="row between" style="margin-bottom:8px"><b>Workouts</b>${canCopy ? `<button class="btn sm primary" id="copy-all">Copy all to my today</button>` : ''}</div>
    ${data.wos.length ? data.wos.map(w => workoutItem(w, mineView, !(mineView && day === today()))).join('') : '<div class="empty">No workouts</div>'}
    <hr><b>Walks & runs</b><div style="height:8px"></div>
    ${data.acts.length ? data.acts.map(a => activityItem(a, mineView)).join('') : '<div class="empty">No walks or runs</div>'}
    <hr><b>Food diary</b> <span class="muted small">· ${water} glasses of water</span><div style="height:8px"></div>
    ${data.meals.length ? data.meals.map((m, i) => mealItem(m, photos[i], mineView)).join('') : '<div class="empty">No meals logged</div>'}
  `, (sheet) => {
    const ca = $('#copy-all', sheet);
    if (ca) ca.onclick = async () => { await copyWorkouts(data.wos); closeSheet(); };
    $$('[data-copy]', sheet).forEach(b => b.onclick = async () => { await copyWorkouts([data.wos.find(w => w.id === b.dataset.copy)]); closeSheet(); });
    bindDeletes(sheet, () => { closeSheet(); render(); });
  });
}
async function copyWorkouts(list) {
  for (const w of list) {
    const { id, created_at, user_id, day, ...rest } = w;
    await api.insert('workouts', { ...rest, day: today(), calories: workoutCalories(rest.category, rest.duration_min) });
  }
  toast(`Copied ${list.length} workout${list.length === 1 ? '' : 's'} to today`);
  if (state.tab === 'track' || state.tab === 'today') render();
}
function workoutDetail(w) {
  const bits = [];
  if (w.weight) bits.push(`${fmt1(w.weight)} ${w.weight_unit || 'lb'}`);
  if (w.sets && w.reps) bits.push(`${w.sets} × ${w.reps}`); else if (w.sets) bits.push(`${w.sets} sets`); else if (w.reps) bits.push(`${w.reps} reps`);
  if (w.duration_min) bits.push(`${fmt1(w.duration_min)} min`);
  if (w.calories) bits.push(`~${w.calories} cal`);
  return bits.join(' · ');
}
function workoutItem(w, canDelete, canCopy) {
  return `<div class="item"><div class="grow"><span class="tag">${esc(w.category)}</span><div class="t">${esc(w.exercise)}</div>
    <div class="d">${esc(workoutDetail(w))}</div>${w.notes ? `<div class="d">${esc(w.notes)}</div>` : ''}
    ${canCopy ? `<button class="btn sm ghost" style="padding:6px 0" data-copy="${w.id}">${ic('copy', 14)} Copy to today</button>` : ''}</div>
    ${canDelete ? `<button class="x" data-del="workouts:${w.id}">${ic('x', 16)}</button>` : ''}</div>`;
}
function activityItem(a, canDelete) {
  const pace = a.distance_mi && a.duration_min ? paceStr(a.duration_min / a.distance_mi) + ' /mi' : null;
  return `<div class="item"><div class="grow"><span class="tag move">${a.source === 'phone' ? 'All-day steps' : String(a.source || '').startsWith('auto') ? autoLabel(a) : (a.kind === 'run' ? 'Run' : 'Walk') + (a.source === 'live' ? ' · tracked' : a.source === 'manual' ? ' · added' : '')}</span>
    <div class="t">${a.steps ? fmtInt(a.steps) + ' steps' : ''}${a.steps && a.distance_mi ? ' · ' : ''}${a.distance_mi ? (+a.distance_mi < 10 ? (+a.distance_mi).toFixed(2) : fmt1(a.distance_mi)) + ' mi' : ''}</div>
    <div class="d">${[a.duration_min ? fmt1(a.duration_min) + ' min' : null, pace, a.calories ? '~' + a.calories + ' cal' : null].filter(Boolean).join(' · ')}</div>
    ${canDelete && a.source !== 'phone' && !String(a.source || '').startsWith('auto') ? `<button class="btn sm ghost" style="padding:6px 0" data-addto="${a.id}">${ic('plus', 14)} Add steps from watch / elsewhere</button>` : ''}</div>
    ${canDelete ? `<button class="x" data-del="activities:${a.id}">${ic('x', 16)}</button>` : ''}</div>`;
}
function mealItem(m, photo, canDelete) {
  return `<div class="item">${photo ? `<img class="thumb" src="${esc(photo)}" alt="" data-full="${esc(photo)}">` : ''}<div class="grow"><span class="tag food">${esc(m.meal_type)}</span>
    <div class="t">${esc(m.description)}</div>${m.calories ? `<div class="d">${m.calories} cal</div>` : ''}</div>
    ${canDelete ? `<button class="x" data-del="meals:${m.id}" data-photo="${esc(m.photo_path || '')}">${ic('x', 16)}</button>` : ''}</div>`;
}
function openAddTo(act, after) {
  openSheet(`<h3>Add to this ${act.kind}</h3>
    <p class="small" style="margin-top:0">Now: <b>${fmtInt(act.steps || 0)}</b> steps · ${fmt1(act.distance_mi || 0)} mi · ${fmt1(act.duration_min || 0)} min.<br>Enter what you did <b>extra</b> on your watch or another app. It gets added on top.</p>
    <div class="grid3">
      <label class="field"><span>+ Steps</span><input id="at-steps" type="number" inputmode="numeric" min="0"></label>
      <label class="field"><span>+ Miles</span><input id="at-mi" type="number" inputmode="decimal" step="0.01" min="0"></label>
      <label class="field"><span>+ Minutes</span><input id="at-min" type="number" inputmode="numeric" min="0"></label>
    </div>
    <div class="err" id="at-err"></div>
    <button class="btn primary block" id="at-save">Add to walk</button>`, (sh) => {
    $('#at-save', sh).onclick = async (e) => {
      const ds = num($('#at-steps', sh).value) || 0, dm = num($('#at-mi', sh).value) || 0, dt = num($('#at-min', sh).value) || 0;
      if (!ds && !dm && !dt) { $('#at-err', sh).textContent = 'Add steps, miles or minutes.'; return; }
      e.target.disabled = true;
      const patch = { steps: (act.steps || 0) + ds || null, distance_mi: +(((+act.distance_mi || 0) + dm).toFixed(2)) || null, duration_min: ((+act.duration_min || 0) + dt) || null };
      patch.calories = moveCalories({ kind: act.kind, ...patch });
      try { await api.update('activities', act.id, patch); closeSheet(); toast(`Added. Now ${fmtInt(patch.steps || 0)} steps`); after && after(); }
      catch (ex) { e.target.disabled = false; $('#at-err', sh).textContent = ex.message; }
    };
  });
}

function bindDeletes(root, after) {
  $$('[data-addto]', root).forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    const id = b.dataset.addto;
    const act = (await api.list('activities', { userId: me.id })).find(a => a.id === id);
    if (act) openAddTo(act, after);
  });
  $$('[data-del]', root).forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    if (!confirmDelete()) return;
    const [table, id] = b.dataset.del.split(':');
    await api.remove(table, id);
    if (b.dataset.photo) await api.removePhoto(b.dataset.photo);
    toast('Deleted'); after();
  });
  $$('[data-full]', root).forEach(img => img.onclick = () => window.open(img.dataset.full, '_blank'));
}
function confirmDelete() { return window.__skipConfirm || window.confirm('Delete this entry?'); }

// ============ TRACK ============
function renderTrack() {
  const main = $('#main');
  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="topbar"><h1>Log</h1></div>
    <div class="seg"><button data-tm="move" class="${state.trackMode === 'move' ? 'on' : ''}">Walk / Run</button><button data-tm="workout" class="${state.trackMode === 'workout' ? 'on' : ''}">Workout</button></div>
    <div id="track-body"></div></div>`;
  $$('[data-tm]').forEach(b => b.onclick = () => { state.trackMode = b.dataset.tm; renderTrack(); });
  state.trackMode === 'move' ? renderMoveForm() : renderWorkoutForm();
}

// ---- Pace worked out automatically from steps per minute (no Start button) ----
const AUTO_PACE = [[108, 'normal'], [122, 'brisk'], [142, 'fast'], [162, 'jog'], [Infinity, 'run']];
const autoLabel = (a) => { const k = String(a.source).split(':')[1] || 'normal'; return `${paceOf(k).label} ${k === 'jog' || k === 'run' ? '' : 'walk'}`.trim() + ' · auto'; };
// Group minutes with 60+ steps into walks (5+ minutes, short pauses allowed) and name the pace from the average steps a minute
function autoSessions(mins) {
  const m = Object.entries(mins || {}).map(([k, v]) => [+k, Math.round(+v || 0)]).filter(([, v]) => v >= 60 && v <= 220).sort((a, b) => a[0] - b[0]);
  const out = []; let cur = null;
  for (const [t, v] of m) {
    if (cur && t - cur.end <= 3) { cur.end = t; cur.steps += v; cur.active++; }
    else { if (cur) out.push(cur); cur = { start: t, end: t, steps: v, active: 1 }; }
  }
  if (cur) out.push(cur);
  return out.filter(x => x.active >= 5).map(x => {
    const spm = x.steps / x.active, pace = AUTO_PACE.find(([lim]) => spm < lim)[1], kind = pace === 'jog' || pace === 'run' ? 'run' : 'walk';
    const duration_min = x.end - x.start + 1, distance_mi = +(x.steps * strideMiles(kind)).toFixed(2);
    return { start: x.start, pace, kind, steps: x.steps, duration_min, distance_mi, calories: moveCalories({ kind, duration_min, distance_mi, steps: x.steps }) };
  });
}
async function saveAutoSessions(day, sessions) {
  const sig = JSON.stringify(sessions.map(x => [x.start, x.steps, x.pace]));
  const key = `squadfit-auto-${me.id}-${day}`;
  try { if (localStorage.getItem(key) === sig) return false; } catch { }
  const old = (await api.list('activities', { userId: me.id, from: day, to: day })).filter(a => String(a.source || '').startsWith('auto'));
  for (const a of old) await api.remove('activities', a.id);
  for (const x of sessions) await api.insert('activities', { day, kind: x.kind, source: 'auto:' + x.pace, steps: x.steps, distance_mi: x.distance_mi, duration_min: x.duration_min, calories: x.calories });
  try { localStorage.setItem(key, sig); } catch { }
  return true;
}
const hhmm = (min) => new Date(2000, 0, 1, Math.floor(min / 60), min % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function autoStepsCard(todays) {
  const phone = todays.find(a => a.source === 'phone');
  const autos = todays.filter(a => String(a.source || '').startsWith('auto'));
  const others = todays.filter(a => a.source !== 'phone' && !String(a.source || '').startsWith('auto'));
  const sess = autoSessions(chipState?.minutes?.[today()]);
  const isApp = !!nativePlugin('StepChip');
  return `<div class="card"><h2>${tile('shoe', 'purple')} Today's steps</h2>
    <div class="row between" style="margin-bottom:6px"><b style="font-size:26px">${fmtInt(phone?.steps || 0)}</b><span class="muted small">${chipOn() ? '✅ counting all day' : isApp ? 'not counting yet' : ''}</span></div>
    <p class="muted small" style="margin-top:0">${chipOn() ? 'Counted automatically, no Start button. Walks of 5+ minutes show below with their pace. Car rides don\'t count.' : isApp ? 'Open the Me tab to turn on all-day steps.' : (CFG.androidAppUrl ? `Get the <a href="${esc(CFG.androidAppUrl)}" style="color:var(--accent)">Android app</a> to count steps automatically.` : '')}</p>
    ${autos.length ? `<div>${autos.map((a) => { const x = sess.find(z => z.steps === a.steps); return activityItem(a, false).replace('<div class="grow">', `<div class="grow">${x ? `<div class="muted small">${hhmm(x.start)}</div>` : ''}`); }).join('')}</div>` : (chipOn() ? '<div class="muted small">No walks of 5+ minutes yet today.</div>' : '')}
    ${others.length ? `<div style="margin-top:10px"><div class="muted small" style="margin-bottom:4px">Added by you</div><div id="today-acts">${others.map(a => activityItem(a, true)).join('')}</div></div>` : ''}
    ${isApp ? `<button class="btn ghost block" id="auto-sync" style="margin-top:8px">${ic('activity', 16)} Update now</button>` : ''}
  </div>`;
}
function todayWalksCard(todays) {
  return `<div class="card"><h2>${tile('shoe', 'purple')} Today's walks & runs</h2>
      <p class="muted small" style="margin-top:0">Keep going on a walk, or add steps you did on your watch or another app.</p>
      <div id="today-acts">${todays.map(a => activityItem(a, true) + (a.source !== 'phone' ? `<button class="btn sm block" style="margin:-2px 0 10px" data-cont="${a.id}">${ic('play', 14)} Continue this ${a.kind}</button>` : '')).join('')}</div>
    </div>`;
}

async function renderMoveForm() {
  const t = today();
  const todays = (await api.list('activities', { userId: me.id, from: t, to: t }));
  $('#track-body').innerHTML = `
    ${autoStepsCard(todays)}
    <div class="card"><h2>${tile('pencil', 'pink')} Add a walk without your phone</h2>
      <p class="muted small" style="margin-top:0">Walked with just your watch, or left your phone behind? Add it here and it's added to your steps. Pick a pace and your minutes and we'll fill in the steps.</p>
      <form id="move-form">
        <div class="seg" id="kind-seg"><button type="button" data-k="walk" class="on">Walk</button><button type="button" data-k="run">Run</button></div>
        <label class="field"><span>Date</span><input type="date" name="day" value="${today()}" max="${today()}" required></label>
        <label class="field"><span>Pace <span class="opt">fills in steps from your minutes</span></span></label>
        <div class="seg mini pace-pick" id="mf-pace">${PACES.filter(p => p.spm).map(p => `<button type="button" data-p="${p.k}">${p.label}</button>`).join('')}</div>
        <div class="grid3">
          <label class="field"><span>Steps</span><input name="steps" inputmode="numeric" type="number" min="0"></label>
          <label class="field"><span>Miles</span><input name="distance_mi" inputmode="decimal" type="number" step="0.01" min="0"></label>
          <label class="field"><span>Minutes</span><input name="duration_min" inputmode="numeric" type="number" min="0"></label>
        </div>
        <div class="err" id="move-err"></div>
        <button class="btn primary block">Save</button>
      </form></div>`;
  $('#today-acts') && bindDeletes($('#today-acts'), renderMoveForm);
  $('#auto-sync') && ($('#auto-sync').onclick = async () => { await syncHealthConnect(true); renderMoveForm(); });
  let kind = 'walk';
  $$('#kind-seg button').forEach(b => b.onclick = () => { $$('#kind-seg button').forEach(x => x.classList.remove('on')); b.classList.add('on'); kind = b.dataset.k; });
  // Pick a pace + minutes and the steps (and miles) fill themselves in
  let mPace = null, autoSteps = null, autoMi = null;
  const mf = $('#move-form'), fSteps = mf.elements.steps, fMi = mf.elements.distance_mi, fMin = mf.elements.duration_min;
  const syncMP = () => $$('#mf-pace button').forEach(x => x.classList.toggle('on', x.dataset.p === mPace));
  const fillFromPace = () => {
    if (!mPace) return;
    const p = paceOf(mPace), min = num(fMin.value) || 0;
    if (!p.spm || !min) return;
    const st = Math.round(min * p.spm);
    if (!fSteps.value || +fSteps.value === autoSteps) { fSteps.value = st; autoSteps = st; }
    const mi = +(st * strideMiles(p.kind)).toFixed(2);
    if (!fMi.value || +fMi.value === autoMi) { fMi.value = mi; autoMi = mi; }
  };
  $$('#mf-pace button').forEach(b => b.onclick = () => {
    mPace = b.dataset.p; syncMP();
    const k = paceOf(mPace).kind;
    if (k) { kind = k; $$('#kind-seg button').forEach(x => x.classList.toggle('on', x.dataset.k === k)); }
    fillFromPace();
  });
  fMin.addEventListener('input', fillFromPace);
  syncMP();
  $('#move-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const row = { day: f.day, kind, source: 'manual', steps: num(f.steps), distance_mi: num(f.distance_mi), duration_min: num(f.duration_min) };
    if (!row.steps && !row.distance_mi) { $('#move-err').textContent = 'Add steps or miles.'; return; }
    row.calories = moveCalories(row);
    await api.insert('activities', row);
    toast('Saved! Nice work'); renderMoveForm();
  };
}

async function renderWorkoutForm() {
  const t = today();
  const [todays, yest] = await Promise.all([
    api.list('workouts', { userId: me.id, from: t, to: t }), api.list('workouts', { userId: me.id, from: addDays(t, -1), to: addDays(t, -1) })]);
  const cats = Object.keys(CATALOG);
  $('#track-body').innerHTML = `
    ${yest.length ? `<div class="card row between"><div><b>Same as yesterday?</b><div class="muted small">${yest.length} workout${yest.length === 1 ? '' : 's'}: ${esc(yest.map(w => w.exercise).slice(0, 3).join(', '))}${yest.length > 3 ? '…' : ''}</div></div><button class="btn sm primary" id="copy-yest">Copy</button></div>` : ''}
    <div class="card"><h2>${tile('dumbbell', 'pink')} Add a workout</h2>
      <form id="wo-form">
        <label class="field"><span>Date</span><input type="date" name="day" value="${t}" max="${t}" required></label>
        <label class="field"><span>Category</span><select name="category" id="wo-cat">${cats.map(c => `<option>${c}</option>`).join('')}</select></label>
        <label class="field" id="ex-wrap"><span>Exercise</span><select name="exercise" id="wo-ex"></select></label>
        <label class="field" id="other-wrap" style="display:none"><span>What did you do?</span><input name="other" id="wo-other" maxlength="60" placeholder="Type the exercise"></label>
        <div class="grid2">
          <label class="field"><span>Weight <span class="opt">optional</span></span><input name="weight" type="number" step="0.5" min="0" inputmode="decimal"></label>
          <label class="field"><span>Unit</span><select name="weight_unit"><option>lb</option><option>kg</option></select></label>
        </div>
        <div class="grid3">
          <label class="field"><span>Sets <span class="opt">opt.</span></span><input name="sets" type="number" min="0" inputmode="numeric"></label>
          <label class="field"><span>Reps <span class="opt">opt.</span></span><input name="reps" type="number" min="0" inputmode="numeric"></label>
          <label class="field"><span>Minutes</span><input name="duration_min" type="number" min="0" inputmode="numeric"></label>
        </div>
        <label class="field"><span>Notes <span class="opt">optional</span></span><input name="notes" maxlength="120"></label>
        <div class="err" id="wo-err"></div>
        <button class="btn primary block">Add workout</button>
      </form></div>
    <div class="card"><h2>Today's workouts</h2><div id="today-wos">${todays.length ? todays.map(w => workoutItem(w, true, false)).join('') : '<div class="empty">Nothing logged yet today</div>'}</div></div>`;
  const cat = $('#wo-cat'), ex = $('#wo-ex');
  const syncEx = () => {
    const list = CATALOG[cat.value];
    ex.innerHTML = [...list, 'Other'].map(x => `<option>${esc(x)}</option>`).join('');
    $('#ex-wrap').style.display = list.length ? '' : 'none';
    syncOther();
  };
  const syncOther = () => { const show = !CATALOG[cat.value].length || ex.value === 'Other'; $('#other-wrap').style.display = show ? '' : 'none'; };
  cat.onchange = syncEx; ex.onchange = syncOther; syncEx();
  bindDeletes($('#today-wos'), renderWorkoutForm);
  if ($('#copy-yest')) $('#copy-yest').onclick = async () => { await copyWorkouts(yest); renderWorkoutForm(); };
  $('#wo-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const isOther = !CATALOG[f.category].length || f.exercise === 'Other';
    const exercise = isOther ? (f.other || '').trim() : f.exercise;
    if (!exercise) { $('#wo-err').textContent = 'Tell us what you did.'; return; }
    const row = { day: f.day, category: f.category, exercise, weight: num(f.weight), weight_unit: f.weight_unit, sets: num(f.sets), reps: num(f.reps), duration_min: num(f.duration_min), notes: f.notes.trim() || null };
    row.calories = workoutCalories(row.category, row.duration_min);
    await api.insert('workouts', row);
    toast('Workout added');
    const keepCat = f.category; await renderWorkoutForm(); $('#wo-cat').value = keepCat; $('#wo-cat').onchange();
  };
}

// ============ LIVE TRACKER ============
const paceStr = (minPerMile) => { if (!isFinite(minPerMile) || minPerMile <= 0 || minPerMile > 60) return '--:--'; const m = Math.floor(minPerMile), s = Math.round((minPerMile - m) * 60); return `${m}:${String(s === 60 ? 0 : s).padStart(2, '0')}`; };
const clock = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };
function haversine(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const SENS_KEY = 'squadfit-step-sensitivity-v3'; // v3: rhythm-checked counter on the raw motion sensor
function openCalibrate(done) {
  const rec = [];
  const mag = (v) => v && v.x != null ? Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) : null;
  const onM = (e) => { const r = mag(e.accelerationIncludingGravity), l = mag(e.acceleration); const m = r ?? l; if (m == null) return; rec.push([m, e.timeStamp || performance.now(), l]); };
  const stop = () => window.removeEventListener('devicemotion', onM);
  openSheet(`<h3>Calibrate your step counter</h3>
    <p class="small" style="margin-top:0">Hold or carry your phone the way you will on your walk (hand or pocket). Tap <b>Start</b>, walk <b>exactly 20 steps</b> counting in your head, then tap <b>Done</b>.</p>
    <div class="big center" id="cal-n" style="font-size:44px;font-weight:800;margin:10px 0">20 steps</div>
    <div class="err" id="cal-err"></div>
    <button class="btn green block" id="cal-go">${ic('play', 16)} Start</button>`, (sheet) => {
    let started = false;
    $('#cal-go', sheet).onclick = async () => {
      if (!started) {
        if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') { try { await DeviceMotionEvent.requestPermission(); } catch { } }
        started = true; rec.length = 0; window.addEventListener('devicemotion', onM);
        $('#cal-n', sheet).textContent = 'Walking…'; $('#cal-go', sheet).innerHTML = `${ic('check', 16)} Done (I walked 20)`; return;
      }
      stop();
      if (rec.length < 30) { $('#cal-err', sheet).textContent = "The phone didn't send any motion. Check Motion access is allowed, then try again."; started = false; $('#cal-go', sheet).innerHTML = `${ic('play', 16)} Try again`; $('#cal-n', sheet).textContent = '20 steps'; return; }
      // Try a range of sensitivities on the recording and keep the one that counts closest to 20
      let best = null;
      for (let sv = 0.15; sv <= 4; sv *= 1.12) {
        const c = createStepCounter({ sensitivity: sv }); let n = 0;
        for (const [m, t] of rec) n = c.push(m, t);
        const err = Math.abs(n - 20);
        if (!best || err < best.err || (err === best.err && Math.abs(Math.log(sv / 0.6)) < Math.abs(Math.log(best.sv / 0.6)))) best = { sv, n, err };
      }
      // Share the recording so the counter can be tuned to real phones
      try { const t0 = rec[0][1]; await api.logMotion?.({ steps: 20, counted: best.n, sensitivity: best.sv, ua: navigator.userAgent, samples: rec.map(([m, t, l]) => [Math.round((t - t0)), +m.toFixed(2), l == null ? null : +l.toFixed(2)]) }); } catch (e) { console.warn(e); }
      if (best.n < 10) { $('#cal-err', sheet).textContent = `Only picked up ${best.n} steps. Try again holding the phone more firmly, or put it in your pocket.`; started = false; $('#cal-go', sheet).innerHTML = `${ic('play', 16)} Try again`; $('#cal-n', sheet).textContent = '20 steps'; return; }
      try { localStorage.setItem(SENS_KEY, String(best.sv)); } catch { }
      closeSheet(); toast(`Calibrated! Counted ${best.n} of 20`); done && done();
    };
  });
  const bd = $('.sheet-backdrop'); bd && bd.addEventListener('click', stop);
}
const savedSensitivity = () => { try { const v = +localStorage.getItem(SENS_KEY); return v > 0 ? v : 0.28; } catch { return 0.28; } };
// Stride length in miles, from height if we have it (walk ~0.414 x height, run ~0.65 x height)
const strideMiles = (kind) => {
  const h = privateStats?.height_in;
  const inches = h ? h * (kind === 'run' ? 0.65 : 0.414) : (kind === 'run' ? 39.6 : 30.2);
  return inches / 63360;
};

// Pace-based steps: realistic steps per minute for each pace
const PACES = [
  { k: 'off', label: 'Off', spm: 0, kind: null },
  { k: 'normal', label: 'Normal', spm: 100, kind: 'walk' },
  { k: 'brisk', label: 'Brisk', spm: 115, kind: 'walk' },
  { k: 'fast', label: 'Fast', spm: 130, kind: 'walk' },
  { k: 'jog', label: 'Jog', spm: 155, kind: 'run' },
  { k: 'run', label: 'Run', spm: 170, kind: 'run' }];
const paceOf = (k) => PACES.find(p => p.k === k) || PACES[1];
const PACE_KEY = 'squadfit-pace';
const STILL_SD = 0.6;   // phone jiggle (m/s²) below this = not walking. Walking is usually 1.5+, standing still with the phone in hand ~0.1-0.4
const STILL_MS = 4000;  // must be still this long before pace steps pause
const MOVE_SD = 1.0;    // movement this strong (or a detected step) = walking
const GAP_MS = window.__gapMs || 90000;   // away (screen off / app closed) longer than this: check before counting that time
const VEH_MPS = 3.1;    // GPS speed over ~7 mph = in a vehicle, not walking
const savedPace = () => { try { return paceOf(localStorage.getItem(PACE_KEY) || 'normal').k; } catch { return 'normal'; } };

// One walk at a time. While it runs you can back out to the rest of the app; a bar above the tabs keeps it handy
let liveSession = null;
function openLive(opts = {}) {
  if (liveSession) { liveSession.show(); if (opts.continueAct) toast('Finish or save your current walk first'); return; }
  const L = { kind: 'walk', running: false, started: false, elapsed: 0, lastTick: 0, meters: 0, steps: 0, last: null, watch: null, timer: null, wake: null,
    counter: createStepCounter({ sensitivity: savedSensitivity() }), motionOk: false, motionWarned: false, motionN: 0,
    indoor: (() => { try { return localStorage.getItem('squadfit-indoor') === '1'; } catch { return false; } })(), pace: savedPace(), paceSteps: 0 };
  const root = document.createElement('div'); root.className = 'live';
  if (window.__skipConfirm) window.__L = L;   // test hook
  root.innerHTML = `
    <div class="row between"><button class="btn ghost sm" id="l-min">${ic('arrow-left', 16)} Back</button><div class="seg" style="margin:0;width:150px" id="l-kind"><button data-k="walk" class="on">Walk</button><button data-k="run">Run</button></div><button class="btn ghost sm icon-only" id="l-close" aria-label="Close">${ic('x', 16)}</button></div>
    <div class="seg mini" id="l-where" style="margin:16px auto 0;width:max-content"><button data-w="out">Outdoors (GPS)</button><button data-w="in">Indoors</button></div>
    <div class="pace-label small muted">Your pace <span class="opt">steps never count lower than this pace</span></div>
    <div class="seg mini pace-pick" id="l-pacepick">${PACES.map(p => `<button data-p="${p.k}">${p.label}</button>`).join('')}</div>
    <div class="big" id="l-time">0:00</div><div class="center muted">duration</div>
    <div class="lstats">
      <div><span class="lic">${ic('pin', 18)}</span><b id="l-dist">0.00</b><span>miles</span></div>
      <div><span class="lic">${ic('zap', 18)}</span><b id="l-pace">--:--</b><span>pace /mi</span></div>
      <div><span class="lic">${ic('shoe', 18)}</span><b id="l-steps">0</b><span>steps</span></div>
      <div><span class="lic">${ic('flame', 18)}</span><b id="l-cal">0</b><span>calories</span></div>
    </div>
    <div class="status" id="l-status">Tap Start when you're ready. Keep this screen open.</div>
    <div class="sensor-row">
      <span class="small muted" style="flex-basis:100%;text-align:center"><span id="l-sensor">${ic('activity', 13)} Step sensor: waiting</span><span id="l-move"></span></span>
      <button class="btn ghost sm" id="l-cal-btn" style="padding:4px 8px">${ic('target', 14)} Calibrate</button>
      <button class="btn ghost sm" id="l-add-btn" style="padding:4px 8px">${ic('plus', 14)} Add from watch</button>
    </div>
    <div class="controls" id="l-controls"><button class="btn green block" id="l-start" >${ic('play', 18)} Start</button></div>`;
  document.body.appendChild(root);
  const status = (s) => $('#l-status', root).textContent = s;
  // Steps shown and saved: the higher of the step sensor and the pace math
  // Android with the step chip: real steps only (no pace guessing, so a car ride adds nothing). Otherwise: sensor or pace, whichever is higher.
  const shown = () => L.useChip ? (L.baseSteps || 0) + (L.extraSteps || 0) + (L.chipSteps || 0)
    : Math.max(L.steps || 0, (L.baseSteps || 0) + (L.extraSteps || 0) + Math.round(L.paceSteps || 0));
  const CHIP_STILL_MS = 12000;   // no steps from the chip for this long = stopped (or in a car): clock pauses
  const pollChip = async (fresh) => {
    if (!L.useChip || L.chipBusy) return;
    L.chipBusy = true;
    try {
      const st = await chipStatus(fresh);
      if (st && typeof st.lifetime === 'number') {
        const d = st.lifetime - (L.chipLast ?? st.lifetime);
        if (L.running && d > 0 && d < 5000) {
          L.chipSteps = (L.chipSteps || 0) + d; update();
          // Moving = at least 4 steps in the last 12 seconds (the odd bump in a car doesn't keep the clock going)
          const now = Date.now(); const h = (L.chipHist = (L.chipHist || []).filter(x => now - x[0] < CHIP_STILL_MS)); h.push([now, d]);
          if (h.reduce((a, x) => a + x[1], 0) >= 4) { L.lastChipAt = now; L.lastMoveAt = now; }
        }
        L.chipLast = st.lifetime;
      }
    } finally { L.chipBusy = false; }
  };
  const syncPace = () => $$('#l-pacepick button', root).forEach(x => x.classList.toggle('on', x.dataset.p === L.pace));
  const paceMsg = () => { const p = paceOf(L.pace); return p.spm ? `${p.label} pace: at least ${p.spm} steps a minute. It auto-pauses when you stand still.` : 'Pace off: steps come from the step counter only.'; };
  // Continue a saved walk: start from its numbers and update the same entry when you finish
  if (opts.continueAct) {
    const c = opts.continueAct;
    Object.assign(L, { kind: c.kind || 'walk', steps: c.steps || 0, meters: (+c.distance_mi || 0) * 1609.34, elapsed: (+c.duration_min || 0) * 60000, contId: c.id, baseSteps: c.steps || 0, baseMi: +c.distance_mi || 0, baseMin: +c.duration_min || 0 });
    L.counter.steps = L.steps;
    $$('#l-kind button', root).forEach(x => x.classList.toggle('on', x.dataset.k === L.kind));
    setTimeout(() => { update(); status(`Continuing your ${L.kind}: ${fmtInt(L.steps)} steps so far. Tap Start to keep going.`); }, 0);
  }
  $$('#l-kind button', root).forEach(b => b.onclick = () => { $$('#l-kind button', root).forEach(x => x.classList.remove('on')); b.classList.add('on'); L.kind = b.dataset.k; update(); });
  $$('#l-pacepick button', root).forEach(b => b.onclick = () => {
    if (L.running) tick();                       // bank the time at the old pace first
    L.pace = b.dataset.p; syncPace();
    try { localStorage.setItem(PACE_KEY, L.pace); } catch { }
    const k = paceOf(L.pace).kind;
    if (k && k !== L.kind) { L.kind = k; $$('#l-kind button', root).forEach(x => x.classList.toggle('on', x.dataset.k === L.kind)); }
    update(); persist(); status(paceMsg());
  });
  syncPace();
  const syncWhere = () => $$('#l-where button', root).forEach(x => x.classList.toggle('on', (x.dataset.w === 'in') === L.indoor));
  syncWhere();
  $$('#l-where button', root).forEach(b => b.onclick = () => {
    if (L.started) { toast('Pick indoors/outdoors before you start'); return; }
    L.indoor = b.dataset.w === 'in'; syncWhere();
    try { localStorage.setItem('squadfit-indoor', L.indoor ? '1' : '0'); } catch { }
    status(L.indoor ? 'Indoors: miles come from your steps (GPS off). Keep the phone in your pocket or hand, not on the treadmill.' : 'Outdoors: GPS tracks miles and pace.');
  });
  $('#l-add-btn', root).onclick = () => {
    if (L.running) { toast('Pause first, then add'); return; }
    openSheet(`<h3>Add steps from your watch or another app</h3>
      <p class="small" style="margin-top:0">These get added to this walk. Then keep tracking or tap Finish to save.</p>
      <div class="grid3">
        <label class="field"><span>+ Steps</span><input id="aw-steps" type="number" inputmode="numeric" min="0"></label>
        <label class="field"><span>+ Miles</span><input id="aw-mi" type="number" inputmode="decimal" step="0.01" min="0"></label>
        <label class="field"><span>+ Minutes</span><input id="aw-min" type="number" inputmode="numeric" min="0"></label>
      </div>
      <button class="btn primary block" id="aw-ok">Add</button>`, (sh) => {
      $('#aw-ok', sh).onclick = () => {
        const ds = num($('#aw-steps', sh).value) || 0, dm = num($('#aw-mi', sh).value) || 0, dt = num($('#aw-min', sh).value) || 0;
        L.extraSteps = (L.extraSteps || 0) + ds; L.steps += ds; L.counter.steps = L.steps;
        L.extraMi = (L.extraMi || 0) + dm; L.meters += dm * 1609.34; L.elapsed += dt * 60000;
        if (ds || dm || dt) L.started = true;
        closeSheet(); update(); controls(); toast('Added to this walk');
      };
    });
  };
  $('#l-cal-btn', root).onclick = () => { if (L.running) { toast('Pause first, then calibrate'); return; } openCalibrate(() => { L.counter = createStepCounter({ sensitivity: savedSensitivity() }); L.counter.steps = L.steps; }); };

  // Indoors: distance comes from steps. Outdoors: from GPS.
  const miles = () => L.indoor ? (shown() - (L.extraSteps || 0) - (L.baseSteps || 0)) * strideMiles(L.kind) + (L.extraMi || 0) + (L.contId ? (L.baseMi || 0) : 0) : L.meters / 1609.34;
  const update = () => {
    const min = L.elapsed / 60000;
    $('#l-time', root).textContent = clock(L.elapsed);
    $('#l-dist', root).textContent = miles().toFixed(2);
    $('#l-pace', root).textContent = miles() > 0.02 ? paceStr(min / miles()) : '--:--';
    $('#l-steps', root).textContent = fmtInt(shown());
    $('#l-cal', root).textContent = fmtInt(moveCalories({ kind: L.kind, duration_min: min, distance_mi: miles(), steps: shown() }));
    refreshBar();
  };
  // ---- Mini bar shown while you use the rest of the app ----
  let bar = null;
  const refreshBar = () => {
    if (!bar) return;
    $('.lb-time', bar).textContent = clock(L.elapsed);
    $('.lb-stats', bar).textContent = `${fmtInt(shown())} steps · ${miles().toFixed(2)} mi`;
    $('.lb-dot', bar).classList.toggle('on', !!L.running && !L.wasStill);
    $('.lb-btn', bar).innerHTML = L.running ? ic('pause', 18) : ic('play', 18);
    $('.lb-btn', bar).setAttribute('aria-label', L.running ? 'Pause' : 'Resume');
  };
  const minimize = () => {
    root.style.display = 'none';
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'livebar';
      bar.innerHTML = `<button class="lb-open"><span class="lb-dot"></span><span class="lb-kind">${L.kind === 'run' ? 'Run' : 'Walk'}</span><b class="lb-time"></b><span class="lb-stats"></span></button><button class="lb-btn"></button>`;
      $('.lb-open', bar).onclick = () => liveSession.show();
      $('.lb-btn', bar).onclick = () => { L.running ? pause() : resume(); refreshBar(); };
      document.body.append(bar);
    }
    $('.lb-kind', bar).textContent = L.kind === 'run' ? 'Run' : 'Walk';
    document.body.classList.add('has-livebar'); refreshBar(); persist();
  };
  const endLive = () => {
    bar?.remove(); bar = null; document.body.classList.remove('has-livebar');
    document.removeEventListener('visibilitychange', onVis);
    root.remove(); liveSession = null;
  };
  liveSession = { show: () => { root.style.display = ''; bar?.remove(); bar = null; document.body.classList.remove('has-livebar'); update(); persist(); } };
  const onPos = (p) => {
    const { latitude: lat, longitude: lon, accuracy } = p.coords;
    if (accuracy > 35) { status(`Waiting for a better GPS signal (±${Math.round(accuracy)}m)…`); return; }
    status('GPS locked. Go go go!');
    const pt = { lat, lon, t: p.timestamp };
    // Vehicle check: going faster than walking/running pace for 10+ seconds = in a car/bus. Back to normal after 45s slow.
    const spd = p.coords.speed != null && p.coords.speed >= 0 ? p.coords.speed : (L.last && pt.t > L.last.t ? haversine(L.last, pt) / ((pt.t - L.last.t) / 1000) : 0);
    if (spd > VEH_MPS) { L.slowSince = 0; L.fastSince ||= pt.t; if (!L.inVehicle && pt.t - L.fastSince >= 10000) { L.inVehicle = true; status('Looks like you\'re in a vehicle, so the walk is paused. It picks up again when you walk.'); } }
    else if (spd < 2.2) { L.fastSince = 0; L.slowSince ||= pt.t; if (L.inVehicle && pt.t - L.slowSince >= 45000) L.inVehicle = false; }
    if (L.wasStill || L.inVehicle) { L.last = pt; return; }   // auto-paused: no miles from GPS drift or driving
    if (L.last) {
      const d = haversine(L.last, pt), dt = (pt.t - L.last.t) / 1000;
      if (d < 3) return;                       // ignore jitter
      if (dt > 0 && d / dt > VEH_MPS) { L.last = pt; return; } // faster than running: a vehicle (or a GPS jump), not miles walked
      L.meters += d;
    }
    L.last = pt; update();
  };
  const onMotion = (e) => {
    // Prefer motion without gravity; fall back to raw motion (the counter adapts either way)
    const lin = e.acceleration, raw = e.accelerationIncludingGravity;
    const a = (raw && raw.x != null) ? raw : lin;
    if (!a || a.x == null) return;
    if (!L.motionOk) { L.motionOk = true; if (!L.useChip) $('#l-sensor', root).innerHTML = `${ic('check', 13)} Step sensor: working`; $('#l-sensor', root).style.color = 'var(--move)'; }
    const m = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    // Keep the first 3 minutes of motion so the counter can be tuned to real phones
    if (!L.rec) L.rec = [];
    if (L.rec.length < 10800) L.rec.push([Math.round(e.timeStamp || performance.now()), +m.toFixed(2)]);
    // Standing-still check: how much the phone has been jiggling over the last 2.5 seconds
    const now = Date.now(); L.lastMotionAt = now;
    const w = (L.mwin = L.mwin || []); w.push([now, m]); while (w.length && now - w[0][0] > 2500) w.shift();
    let calm = false;
    if (w.length > 15) {
      let sum = 0, sq = 0; for (const [, v] of w) { sum += v; sq += v * v; }
      const mean = sum / w.length, sd = Math.sqrt(Math.max(0, sq / w.length - mean * mean));
      L.sd = sd;
      if (sd >= MOVE_SD) L.lastMoveAt = now;   // walking-strength movement (a car's hum is gentler)
      else if (sd < STILL_SD) calm = now - w[0][0] > 2000;     // a full 2+ seconds of barely any movement
    }
    const before = L.counter.steps;
    L.steps = L.counter.push(m, e.timeStamp || performance.now());
    if (calm && L.steps !== before) { L.counter.steps = before; L.steps = before; }
    else if (L.steps !== before && L.wasStill && (L.sd || 0) < MOVE_SD) { L.counter.steps = before; L.steps = before; }   // paused: car hum / fidgeting isn't steps
    else if (L.steps !== before && (L.sd || 0) >= STILL_SD) L.lastMoveAt = now;   // a real step = moving   // shuffling or handling the phone while stood still: not steps
    if (L.steps !== before) { $('#l-steps', root).textContent = fmtInt(shown()); if (L.indoor) update(); }
  };
  const LIVE_KEY = 'squadfit-live-' + me.id;
  const persist = () => { try { localStorage.setItem(LIVE_KEY, JSON.stringify({ kind: L.kind, elapsed: L.elapsed, meters: L.meters, steps: L.steps, extraSteps: L.extraSteps || 0, extraMi: L.extraMi || 0, contId: L.contId || null, autoCreated: !!L.autoCreated, baseSteps: L.baseSteps || 0, baseMi: L.baseMi || 0, baseMin: L.baseMin || 0, indoor: L.indoor, segs: L.segs || [], pace: L.pace, paceSteps: L.paceSteps || 0, useChip: !!L.useChip, chipSteps: L.chipSteps || 0, chipLast: L.chipLast ?? null, running: !!L.running, minimized: !!bar, hiddenAt: L.hiddenAt || 0, at: Date.now(), day: today() })); } catch { } };
  const clearSaved = () => { try { localStorage.removeItem(LIVE_KEY); } catch { } };
  const tick = () => {
    const n = Date.now(); let dt = n - L.lastTick; L.lastTick = n;
    // Screen off / in another app: nothing is counted live; it's checked when you come back (see onVis)
    if (L.running && (L.hiddenAt || document.visibilityState === 'hidden')) { persist(); return; }
    // Back after a long time away: don't assume it was all walking (could've been sitting or driving). Check first.
    if (L.running && dt > GAP_MS) { const from = n - dt; dt = 0; handleGap(from, n); }
    // Pace steps keep adding while moving, and while the screen is locked (no sensor then, so we trust the pace).
    // They stop when the sensor shows you've been standing still for a few seconds.
    const sensorLive = !L.hiddenAt && document.visibilityState !== 'hidden' && n - (L.lastMotionAt || 0) < 2000;
    if (L.useChip && L.running && n - (L.lastChipPoll || 0) >= 1500) { L.lastChipPoll = n; pollChip(); }
    const still = L.useChip ? (n - (L.lastChipAt || 0) > CHIP_STILL_MS || !!L.inVehicle)
      : ((sensorLive && n - (L.lastMoveAt || 0) > STILL_MS) || !!L.inVehicle);
    // Auto-pause: standing still stops the clock (and so calories), pace steps and miles
    if (!still) L.elapsed += dt;
    if (L.running && !still && !L.useChip) L.paceSteps = (L.paceSteps || 0) + dt / 60000 * paceOf(L.pace).spm;
    const mv = $('#l-move', root);
    if (mv) mv.textContent = sensorLive ? ` · movement ${(L.sd || 0).toFixed(2)}${still ? ' (still)' : ''}` : (L.running ? ' · no motion data' : '');
    if (L.running && still !== L.wasStill) {
      L.wasStill = still;
      const el = $('#l-sensor', root);
      if (still) {   // take back the few seconds you were already stood still before we noticed
        const back = Math.min(n - (L.lastMoveAt || n), (L.useChip ? CHIP_STILL_MS : STILL_MS) + 3000);
        L.paceSteps = Math.max(0, (L.paceSteps || 0) - back / 60000 * paceOf(L.pace).spm);
        L.elapsed = Math.max(0, L.elapsed - back);
        update();
      }
      if (still) { el.innerHTML = L.inVehicle ? `${ic('pause', 13)} In a vehicle: auto-paused` : `${ic('pause', 13)} Not moving: auto-paused`; el.style.color = 'var(--gold, #ffc94d)'; }
      else if (L.useChip) { el.innerHTML = `${ic('check', 13)} Phone step chip: counting`; el.style.color = 'var(--move)'; }
      else if (L.motionOk) { el.innerHTML = `${ic('check', 13)} Step sensor: working`; el.style.color = 'var(--move)'; }
    }
    update(); persist();
    // Auto-save every minute while walking, so the squad sees steps as they happen
    if (L.running && n - (L.lastAuto || n) >= 60000) { L.lastAuto = n; if ((shown() || null) !== L.savedSteps) saveProgress().catch(() => {}); }
  };
  // Steps the phone itself counted between two times (Android app, from Samsung Health / Health Connect)
  const phoneStepsBetween = async (a, b) => {
    const H = nativeHealth(); if (!H) return null;
    try {
      const { samples = [] } = await H.queryAggregated({ dataType: 'steps', startDate: new Date(a).toISOString(), endDate: new Date(b).toISOString(), bucket: 'hour', aggregation: 'sum' });
      return Math.round(samples.reduce((x, sm) => x + (sm.value || 0), 0));
    } catch (e) { console.warn('gap steps', e); return null; }
  };
  // Credit time away only for real movement, so a drive (or sitting on the couch) never counts as walking
  const handleGap = async (a, b) => {
    const gap = b - a, mins = Math.max(1, Math.round(gap / 60000)), spm = paceOf(L.pace).spm || 100;
    const credit = (ms, steps) => { L.elapsed += ms; L.paceSteps = (L.paceSteps || 0) + steps; update(); persist(); };
    if (L.indoor && !nativeHealth()) { credit(gap, gap / 60000 * paceOf(L.pace).spm); return; }   // treadmill/indoors: no driving
    let steps = null;
    if (L.useChip) {   // the chip kept counting while you were away: exactly the steps you took
      L.chipBusy = true;
      try { const st = await chipStatus(true); if (st && typeof st.lifetime === 'number') { steps = Math.max(0, st.lifetime - (L.chipLast ?? st.lifetime)); L.chipLast = st.lifetime; L.chipSteps = (L.chipSteps || 0) + steps; if (steps) L.lastChipAt = Date.now(); } } finally { L.chipBusy = false; }
      if (steps != null) {
        const ms = Math.min(gap, steps / spm * 60000);
        L.elapsed += ms; update(); persist();
        const skipped = Math.round((gap - ms) / 60000);
        status(skipped >= 2 ? `Welcome back! You took ${fmtInt(steps)} steps while you were away. ${skipped} min had no steps (sitting or driving), so it wasn't counted.` : `Welcome back! You took ${fmtInt(steps)} steps while you were away.`);
        return;
      }
    }
    if (steps == null) steps = await phoneStepsBetween(a, b);
    // Samsung Health sometimes hasn't sent its latest steps yet. If the number looks too low for the time away, ask.
    const paceGuess = Math.round(gap / 60000 * (paceOf(L.pace).spm || 100));
    if (steps != null && gap > 5 * 60000 && steps < paceGuess * 0.5) {
      openSheet(`<h3>You were away ${mins} min</h3>
        <p class="muted" style="margin-top:0">Samsung Health only shows ${fmtInt(steps)} steps for that time so far. Were you walking the whole time?</p>
        <button class="btn primary block" id="gap-yes">Yes, count about ${fmtInt(paceGuess)} steps</button>
        <button class="btn block" id="gap-no" style="margin-top:8px">No, keep ${fmtInt(steps)}</button>`, (sh) => {
        $('#gap-yes', sh).onclick = () => { credit(gap, paceGuess); closeSheet(); status(`Added ${mins} min of walking.`); };
        $('#gap-no', sh).onclick = () => { credit(Math.min(gap, steps / spm * 60000), steps); closeSheet(); status(`Kept ${fmtInt(steps)} steps.`); };
      });
      return;
    }
    if (steps != null) {
      // The phone's own step chip: real steps only. Time counted = how long those steps take at your pace.
      const ms = Math.min(gap, steps / spm * 60000);
      credit(ms, steps);
      const skipped = Math.round((gap - ms) / 60000);
      status(skipped >= 2 ? `Welcome back! Counted ${fmtInt(steps)} real steps while you were away. ${skipped} min looked like sitting or driving, so it wasn't counted.` : `Welcome back! Counted ${fmtInt(steps)} steps from your phone while you were away.`);
      return;
    }
    // No phone step data: ask instead of guessing
    openSheet(`<h3>You were away ${mins} min</h3>
      <p class="muted" style="margin-top:0">Were you walking or running that whole time? If you were driving or sitting, we won't count it.</p>
      <button class="btn primary block" id="gap-yes">Yes, count it</button>
      <button class="btn block" id="gap-no" style="margin-top:8px">No, don't count it</button>`, (sh) => {
      $('#gap-yes', sh).onclick = () => { credit(gap, gap / 60000 * paceOf(L.pace).spm); closeSheet(); status(`Added ${mins} min of walking.`); };
      $('#gap-no', sh).onclick = () => { closeSheet(); status(mins === 1 ? 'Got it. That minute wasn\'t counted.' : `Got it. Those ${mins} min weren't counted.`); };
    });
  };
  const onVis = async () => {
    if (!L.running) return;
    if (document.visibilityState === 'hidden') { tick(); L.hiddenAt = Date.now(); persist(); return; }
    const goneMs = L.hiddenAt ? Date.now() - L.hiddenAt : 0;
    if (L.hiddenAt) {
      // Short trip out of the app: count it at your pace. Long: only real steps / ask (could've been a drive)
      if (goneMs > GAP_MS) handleGap(L.hiddenAt, Date.now());
      else { L.elapsed += goneMs; L.paceSteps = (L.paceSteps || 0) + goneMs / 60000 * paceOf(L.pace).spm; }
    }
    L.lastTick = Date.now(); L.lastMoveAt = Date.now(); L.mwin = []; L.wasStill = false;   // fresh start for the stand-still check
    const wasHidden = L.hiddenAt; L.hiddenAt = 0; tick(); L.hiddenAt = wasHidden;
    if (L.hiddenAt && nativeHealth() && !L.useChip) { L.hiddenAt = 0; if (await syncWalkFromPhone() && goneMs <= GAP_MS) status('Welcome back! Steps caught up from your phone\'s step counter.'); }
    else if (L.hiddenAt) {
      const gone = Date.now() - L.hiddenAt; L.hiddenAt = 0; L.hiddenMs = (L.hiddenMs || 0) + gone;
      if (gone > GAP_MS) { /* handled by the "were you walking?" check */ }
      else if (gone > 15000 && paceOf(L.pace).spm) status(`Welcome back! Your ${paceOf(L.pace).label.toLowerCase()} pace kept counting while the screen was off.`);
      else if (gone > 15000) status(`Steps paused for ${Math.round(gone / 60000) || '<1'} min while the screen was off. Keep the screen on for the best count. You can add the missing steps when you finish.`);
    }
    if (!L.wake) { try { L.wake = await navigator.wakeLock?.request('screen'); L.wake?.addEventListener?.('release', () => { L.wake = null; }); } catch { } }
  };
  document.addEventListener('visibilitychange', onVis);
  const resume = async () => {
    if (!L.started) {
      L.started = true;
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        let r = 'denied';
        try { r = await DeviceMotionEvent.requestPermission(); } catch { }
        if (r !== 'granted') { L.motionWarned = true; status('Step counting needs Motion access. Close and reopen the app, tap Start and choose Allow. Miles and time still count.'); }
      }
      // If the phone sends no motion at all, say so instead of silently showing 0 steps
      setTimeout(() => { if (L.running && !L.useChip && !L.motionOk && !L.motionWarned) { L.motionWarned = true; $('#l-sensor', root).innerHTML = `${ic('x', 13)} Step sensor: not working`; $('#l-sensor', root).style.color = 'var(--danger)'; if (!paceOf(L.pace).spm) status('Your phone isn\'t sending motion to the app. iPhone: Settings > Apps > Safari > Motion & Orientation Access ON, then reopen the app.'); } }, 4000);
    }
    L.running = true; L.lastTick = Date.now(); L.lastAuto = Date.now(); L.lastMoveAt = Date.now(); L.wasStill = false; L.mwin = [];
    // Android app with the step chip: count real steps from it
    if (!L.reopened || !L.useChip) {
      const st = await ensureChip();
      if (chipOn()) {
        L.useChip = true; L.chipLast = st.lifetime; L.lastChipAt = Date.now();
        $('#l-sensor', root).innerHTML = `${ic('check', 13)} Phone step chip: counting`; $('#l-sensor', root).style.color = 'var(--move)';
        const pl = $('.pace-label', root); if (pl) pl.innerHTML = 'Your pace <span class="opt">for calories and Walk/Run</span>';
      }
    } else L.lastChipAt = Date.now();
    if (L.useChip) { $('#l-sensor', root).innerHTML = `${ic('check', 13)} Phone step chip: counting`; $('#l-sensor', root).style.color = 'var(--move)'; }
    L.segs = L.segs || [];   // walking time windows (for the phone's step counter)
    if (!(L.reopened && L.segs.length && L.segs[L.segs.length - 1][1] == null)) L.segs.push([Date.now(), null]);
    L.reopened = false;
    if (L.useChip) status('Counting real steps from your phone\'s step chip. Lock the screen or leave the app, it keeps counting. Car rides don\'t count.');
    else if (nativeHealth()) status('Counting with your phone\'s step counter, so steps still count if you lock the screen or leave the app.');
    else status(paceMsg());
    L.timer = setInterval(tick, 1000);
    window.addEventListener('devicemotion', onMotion);
    if (L.indoor) { if (!paceOf(L.pace).spm) status('Indoors: counting steps. Miles are worked out from your steps.'); }
    else if ('geolocation' in navigator) {
      L.last = null;
      L.watch = navigator.geolocation.watchPosition(onPos, (err) => status(err.code === 1 ? 'Location is blocked. Allow location for this site to track miles.' : 'GPS unavailable right now. Steps and time still count.'), { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    } else status('No GPS on this device. Steps and time still count.');
    try { L.wake = await navigator.wakeLock?.request('screen'); L.wake?.addEventListener?.('release', () => { L.wake = null; }); } catch { }
    controls();
  };
  const pause = () => {
    L.running = false; clearInterval(L.timer); tick();
    if (L.segs?.length && !L.segs[L.segs.length - 1][1]) L.segs[L.segs.length - 1][1] = Date.now();
    persist();
    window.removeEventListener('devicemotion', onMotion);
    if (L.watch != null) navigator.geolocation.clearWatch(L.watch);
    L.wake?.release?.(); L.wake = null;
    status('Paused'); controls(); refreshBar();
  };
  // Save the walk so far, so steps show everywhere (home, calendar, leaderboard) right away
  // Android app: ask the phone's own step counter (Health Connect) how many steps were taken during this walk.
  // This counts even while the screen was locked or the app was closed.
  const syncWalkFromPhone = async () => {
    const H = nativeHealth(); if (!H || !L.segs?.length) return false;
    try {
      let total = 0;
      for (const [a, b] of L.segs) {
        const end = b || Date.now(); if (end - a < 5000) continue;
        const { samples = [] } = await H.queryAggregated({ dataType: 'steps', startDate: new Date(a).toISOString(), endDate: new Date(end).toISOString(), bucket: 'hour', aggregation: 'sum' });
        total += samples.reduce((x, sm) => x + (sm.value || 0), 0);
      }
      total = Math.round(total);
      if (!total) return false;
      L.steps = (L.baseSteps || 0) + (L.extraSteps || 0) + total; L.counter.steps = L.steps; update();
      return true;
    } catch (e) { console.warn('walk steps from phone', e); return false; }
  };
  const rowNow = () => {
    const row = { kind: L.kind, steps: shown() || null, distance_mi: +miles().toFixed(2) || null, duration_min: Math.round(L.elapsed / 600) / 100 || null };
    row.calories = moveCalories(row); return row;
  };
  const saveProgress = async () => {
    const row = rowNow();
    if (!row.steps && !row.distance_mi && (row.duration_min || 0) < 0.2) return false;
    if (L.contId) await api.update('activities', L.contId, row);
    else { const r = await api.insert('activities', { day: today(), source: 'live', ...row }); L.contId = r.id; L.autoCreated = true; }
    L.savedSteps = row.steps; persist(); return true;
  };
  // Send the motion recording with counted vs saved steps (helps tune the counter). Never blocks saving.
  const sendRecording = (savedSteps) => {
    if (!L.rec || L.rec.length < 120) return;
    const t0 = L.rec[0][0], sensorSteps = (L.steps || 0) - (L.extraSteps || 0) - (L.baseSteps || 0);
    try { api.logMotion?.({ type: 'walk', counted: sensorSteps, saved: (savedSteps || 0) - (L.baseSteps || 0) - (L.extraSteps || 0), indoor: !!L.indoor, kind: L.kind, sensitivity: savedSensitivity(), ua: navigator.userAgent, samples: L.rec.map(([t, m]) => [t - t0, m]) }); } catch { }
    L.rec = [];
  };
  const pauseAndSave = async () => {
    if (L.useChip && L.running) { L.lastChipPoll = 0; await pollChip(true); }   // count every step up to now before pausing
    pause(); await syncWalkFromPhone(); sendRecording(shown());
    try { if (await saveProgress()) { status(`Paused and saved: ${fmtInt(shown())} steps. Tap Resume to keep going.`); toast('Saved'); } }
    catch (e) { status('Paused. Couldn\'t save (no connection?). Tap Finish & save when you\'re back online.'); }
  };
  const finish = async () => {
    if (L.running) pause();
    await syncWalkFromPhone();
    const duration_min = Math.round(L.elapsed / 600) / 100;
    const mi = +miles().toFixed(2);
    const est = !L.indoor && mi >= 0.05 ? Math.round(mi / strideMiles(L.kind)) : 0;
    if (!shown() && !est && duration_min < 0.2) { toast('Nothing recorded yet'); return; }
    const byPace = !L.useChip && Math.round(L.paceSteps || 0) > 0 && shown() > (L.steps || 0);
    const suggested = shown() || est;
    if (L.hiddenAt) { L.hiddenMs = (L.hiddenMs || 0) + (Date.now() - L.hiddenAt); L.hiddenAt = 0; }
    const activeMin = Math.max(0.1, (L.elapsed - (L.hiddenMs || 0)) / 60000), offMin = (L.hiddenMs || 0) / 60000;
    const cadence = Math.min(190, L.steps / activeMin); // steps per minute while counting
    const missing = !L.useChip && !byPace && offMin >= 0.5 && L.steps >= 30 ? Math.round(cadence * offMin) : 0;
    // Let them check the numbers before saving (e.g. against Apple Health / Google Fit)
    openSheet(`<h3>Save your ${L.kind}</h3>
      <p class="muted small" style="margin-top:0">Check your steps before saving. You can fix them if they look off.</p>
      <label class="field"><span>Steps <span class="opt">fix this if you counted your steps</span></span><input id="sv-steps" type="number" inputmode="numeric" min="0" value="${suggested || ''}"></label>
      ${missing ? `<div class="notice"><div>The screen was off for about <b>${Math.round(offMin)} min</b>, so steps weren't counted then. At your pace that's about <b>${fmtInt(missing)}</b> more. <button type="button" class="btn sm" id="sv-fill" style="margin-top:6px">Add ${fmtInt(missing)} steps</button></div></div>` : ''}
      ${byPace ? `<div class="muted small" style="margin:-4px 0 10px">Worked out from your pace${L.steps ? ` (step counter had ${fmtInt(L.steps)})` : ''}.</div>` : ''}
      ${est && L.steps && !byPace && Math.abs(est - L.steps) / Math.max(est, 1) > 0.25 ? `<div class="notice"><div>Your phone counted <b>${fmtInt(L.steps)}</b> steps. Your ${mi} mi suggests about <b>${fmtInt(est)}</b>. <button type="button" class="btn sm" id="sv-est" style="margin-top:6px">Use ${fmtInt(est)}</button></div></div>` : ''}
      <label class="field"><span>Miles</span><input id="sv-mi" type="number" inputmode="decimal" step="0.01" min="0" value="${mi || ''}"></label>
      <div class="muted small" style="margin-bottom:12px">Time: ${clock(L.elapsed)}</div>
      <button class="btn primary block" id="sv-save">Save</button>`, (sheet) => {
      $('#sv-est', sheet) && ($('#sv-est', sheet).onclick = () => { $('#sv-steps', sheet).value = est; });
      $('#sv-fill', sheet) && ($('#sv-fill', sheet).onclick = (ev) => { $('#sv-steps', sheet).value = L.steps + missing; ev.target.disabled = true; ev.target.textContent = 'Added'; if (L.indoor) $('#sv-mi', sheet).value = +((L.steps + missing) * strideMiles(L.kind)).toFixed(2); });
      $('#sv-save', sheet).onclick = async (e) => {
        e.target.disabled = true;
        const row = { day: today(), kind: L.kind, source: 'live', steps: num($('#sv-steps', sheet).value), distance_mi: num($('#sv-mi', sheet).value), duration_min };
        row.calories = moveCalories(row);
        try { if (L.contId) { const { day, source, ...patch } = row; await api.update('activities', L.contId, patch); } else await api.insert('activities', row); } catch (ex) { e.target.disabled = false; throw ex; }
        sendRecording(row.steps);
        L.contId = null;
        clearSaved(); document.removeEventListener('visibilitychange', onVis);
        closeSheet(); endLive(); toast('Saved! Great job'); render();
      };
    });
  };
  const restart = async () => {
    if (!window.__skipConfirm && !confirm('Start over? This clears the time, miles and steps you just tracked.')) return;
    if (L.running) pause();
    try {
      if (L.contId && L.autoCreated) await api.remove('activities', L.contId);                     // walk started in this session: remove it
      else if (L.contId) { const base = { steps: L.baseSteps || null, distance_mi: L.baseMi || null, duration_min: L.baseMin || null }; base.calories = moveCalories({ kind: L.kind, ...base }); await api.update('activities', L.contId, base); } // continued walk: back to how it was
    } catch (e) { console.warn(e); }
    Object.assign(L, { paceSteps: 0, elapsed: 0, meters: 0, steps: 0, last: null, started: false, hiddenMs: 0, hiddenAt: 0, extraSteps: 0, extraMi: 0, contId: null, autoCreated: false, baseSteps: 0, baseMi: 0, baseMin: 0, segs: [] });
    L.counter = createStepCounter({ sensitivity: savedSensitivity() });
    clearSaved(); update(); controls(); status('Cleared. Tap Start when you\'re ready.');
  };
  const controls = () => {
    const c = $('#l-controls', root);
    c.innerHTML = L.running
      ? `<button class="btn block" id="l-pause" >${ic('pause', 18)} Pause & save</button><button class="btn primary block" id="l-finish" >${ic('stop', 18)} Finish & save</button>`
      : `<button class="btn green block" id="l-resume" >${ic('play', 18)} ${L.started ? 'Resume' : 'Start'}</button>${L.started ? `<button class="btn primary block" id="l-finish" >${ic('stop', 18)} Finish & save</button>` : ''}`;
    if (L.started) { c.insertAdjacentHTML('beforeend', `<button class="btn ghost sm restart" id="l-restart">${ic('activity', 14)} Start over</button>`); $('#l-restart', root).onclick = restart; }
    $('#l-pause', root) && ($('#l-pause', root).onclick = pauseAndSave);
    $('#l-resume', root) && ($('#l-resume', root).onclick = resume);
    $('#l-finish', root) && ($('#l-finish', root).onclick = finish);
  };
  // Recover a session that was cut off (app closed, phone restarted)
  try {
    const saved = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null');
    if (!opts.continueAct && saved && saved.day === today() && Date.now() - saved.at < 6 * 3600e3 && saved.elapsed > 5000) {
      Object.assign(L, { kind: saved.kind, elapsed: saved.elapsed, meters: saved.meters, steps: saved.steps, started: true, extraSteps: saved.extraSteps || 0, extraMi: saved.extraMi || 0, contId: saved.contId || null, autoCreated: !!saved.autoCreated, baseSteps: saved.baseSteps || 0, baseMi: saved.baseMi || 0, baseMin: saved.baseMin || 0, indoor: !!saved.indoor, segs: saved.segs || [], pace: saved.pace || L.pace, paceSteps: saved.paceSteps || 0, useChip: !!saved.useChip, chipSteps: saved.chipSteps || 0, chipLast: saved.chipLast ?? undefined });
      syncWhere(); syncPace();
      L.counter.steps = saved.steps || 0;
      $$('#l-kind button', root).forEach(x => x.classList.toggle('on', x.dataset.k === L.kind));
      if (saved.running) {
        // The phone closed the app while you were walking: carry on as if it never stopped.
        // The time away counts like a locked screen (pace steps keep adding; Android adds real phone steps on pause/finish).
        const away = Math.max(0, Math.min(Date.now() - (saved.hiddenAt || saved.at), 3 * 3600e3));   // from when you left the app
        L.reopened = true;
        if (away > GAP_MS) setTimeout(() => handleGap(Date.now() - away, Date.now()), 300);
        else { L.elapsed += away; L.paceSteps = (L.paceSteps || 0) + away / 60000 * paceOf(L.pace).spm; }
        if (saved.minimized) setTimeout(() => minimize(), 0);   // you'd backed out to the app: come back to the dashboard + mini bar
        setTimeout(() => { resume().then(() => { if (away <= GAP_MS) status('Still going!'); }); }, 0);
      } else { update(); status('We saved your unfinished session. Resume or finish & save.'); }
    } else if (!opts.continueAct) clearSaved();
  } catch { }
  if (opts.continueAct) L.started = true;
  controls();
  $('#l-close', root).onclick = () => {
    const unsaved = L.started && L.elapsed > 5000 && (!L.contId || L.savedSteps !== (shown() || null));
    if (unsaved && !window.__skipConfirm && !confirm('You have steps that aren\'t saved yet. Close without saving them?')) return;
    if (L.running) pause();
    clearSaved(); endLive(); render();
  };
  $('#l-min', root).onclick = () => { minimize(); render(); };
}

// ============ FOOD ============
async function renderFood() {
  const main = $('#main'), day = state.foodDay, uidv = state.viewUser, mineView = isMe(uidv);
  if (hiddenFor(byId(uidv))) {
    main.innerHTML = `<div class="screen">${demoBanner()}<div class="topbar"><h1>Food diary</h1></div>${peopleChips()}${privateCard(byId(uidv), 'her food and water')}</div>`;
    bindChips(renderFood); return;
  }
  const [meals, waterRows] = await Promise.all([api.list('meals', { userId: uidv, from: day, to: day }), api.listWater({ from: day, to: day })]);
  const glasses = waterRows.find(w => w.user_id === uidv)?.glasses || 0;
  const photos = await Promise.all(meals.map(m => api.photoUrl(m.photo_path)));
  const totalCal = meals.reduce((s, m) => s + (m.calories || 0), 0);
  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="topbar"><h1>Food diary</h1>${mineView ? '<button class="btn primary sm" id="add-meal">+ Add meal</button>' : ''}</div>
    ${peopleChips()}
    <div class="card row between">
      <button class="icon-btn" id="d-prev">${ic('chevL', 18)}</button>
      <div class="center"><b>${esc(prettyDay(day))}</b>${totalCal ? `<div class="muted small">${fmtInt(totalCal)} cal logged</div>` : ''}</div>
      <button class="icon-btn" id="d-next" ${day >= today() ? 'disabled' : ''}>${ic('chevR', 18)}</button>
    </div>
    <div class="card"><h2>${tile('droplet', 'blue')} Water <span class="muted small" style="font-weight:400">${glasses} of 8 glasses</span></h2>
      <div class="water">${Array.from({ length: Math.max(8, glasses) }, (_, i) => `<button ${mineView ? '' : 'disabled'} data-g="${i + 1}" class="${i < glasses ? 'on' : ''}">${ic('droplet', 18)}</button>`).join('')}
      ${mineView ? `<button data-g="${glasses + 1}" title="Add">${ic('plus', 16)}</button>` : ''}</div>
      ${mineView ? '<div class="muted small" style="margin-top:8px">Tap a glass to set your count.</div>' : ''}
    </div>
    ${MEALS.map(type => { const list = meals.map((m, i) => [m, photos[i]]).filter(([m]) => m.meal_type === type);
      return `<div class="card"><h2>${type}</h2>${list.length ? list.map(([m, p]) => mealItem(m, p, mineView)).join('') : `<div class="empty">${mineView ? 'Nothing yet' : 'Nothing logged'}</div>`}</div>`; }).join('')}
  </div>`;
  bindChips(renderFood);
  $('#d-prev').onclick = () => { state.foodDay = addDays(day, -1); renderFood(); };
  $('#d-next').onclick = () => { if (day < today()) { state.foodDay = addDays(day, 1); renderFood(); } };
  if (mineView) {
    $('#add-meal').onclick = () => openMealSheet(day);
    $$('.water [data-g]').forEach(b => b.onclick = async () => { let g = +b.dataset.g; if (g === glasses && b.classList.contains('on')) g--; await api.setWater(day, g); reportCounts(); renderFood(); });
  }
  bindDeletes(main, renderFood);
}
function guessMeal() { const h = new Date().getHours(); return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snack'; }
// Samsung "high efficiency" photos (HEIF/HEIC) can't be read by the browser, so convert those first (converter only loads when needed)
let heicLib = null;
const loadHeic = () => heicLib ||= new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'vendor/heic2any.min.js'; sc.onload = () => res(window.heic2any); sc.onerror = () => { heicLib = null; rej(new Error('converter')); }; document.head.append(sc); });
const looksHeic = (f) => /hei[cf]/i.test(f.type || '') || /\.hei[cf]$/i.test(f.name || '');
async function decodeImage(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { } }
  const url = URL.createObjectURL(blob);
  try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function resizeImage(file, max = 1000) {
  let img = null;
  if (!looksHeic(file)) { try { img = await decodeImage(file); } catch { } }
  if (!img) {   // HEIF/HEIC, or something the phone's browser couldn't open: convert to JPEG then try again
    const h2a = await loadHeic();
    const out = await h2a({ blob: file, toType: 'image/jpeg', quality: 0.85 });
    img = await decodeImage(Array.isArray(out) ? out[0] : out);
  }
  const w = img.width, h = img.height;
  const scale = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
}
function openMealSheet(day) {
  const g = guessMeal();
  openSheet(`<h3>Add a meal · ${esc(prettyDay(day))}</h3>
    <form id="meal-form">
      <label class="field"><span>Meal</span><select name="meal_type">${MEALS.map(m => `<option ${m === g ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <label class="field"><span>Quick pick <span class="opt">tap one, then change it if you like</span></span></label>
      <div class="quickpicks">${QUICK_MEALS.map(([n, c], i) => `<button type="button" data-qm="${i}">${esc(n)} <em>${c}</em></button>`).join('')}</div>
      <label class="field"><span>What did you eat?</span><textarea name="description" required maxlength="200" placeholder="e.g. Ackee and saltfish with 2 boiled dumplings"></textarea></label>
      <label class="field"><span>Calories <span class="opt">optional</span></span><input name="calories" type="number" min="0" inputmode="numeric"></label>
      <label class="field"><span>Photo of your meal <span class="opt">optional</span></span>
        <div class="photo-drop" id="photo-drop">${ic('camera', 26)}<b>Add a photo</b><small>Take one or choose from your gallery</small>
          <img id="meal-preview" alt=""><button type="button" class="photo-x" id="photo-x" aria-label="Remove photo">${ic('x', 16)}</button></div>
        <input name="photo" type="file" accept="image/*,.heic,.heif" hidden></label>
      <div class="err" id="meal-err"></div>
      <button class="btn primary block">Save meal</button>
    </form>`, (sheet) => {
    const fileIn = $('input[type=file]', sheet);
    const drop = $('#photo-drop', sheet), pv = $('#meal-preview', sheet);
    $$('[data-qm]', sheet).forEach(b => b.onclick = () => {
      const [n, c] = QUICK_MEALS[+b.dataset.qm], f = $('#meal-form', sheet);
      f.description.value = n; f.calories.value = c;
      $$('[data-qm]', sheet).forEach(x => x.classList.toggle('on', x === b));
    });
    drop.onclick = (e) => { if (!e.target.closest('#photo-x')) fileIn.click(); };
    fileIn.onchange = () => { const f = fileIn.files[0]; if (f) { pv.src = URL.createObjectURL(f); drop.classList.add('has'); } };
    $('#photo-x', sheet).onclick = (e) => { e.preventDefault(); e.stopPropagation(); fileIn.value = ''; pv.removeAttribute('src'); drop.classList.remove('has'); };
    $('#meal-form', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Saving…';
      try {
        const f = new FormData(e.target);
        let photo_path = null;
        const file = fileIn.files[0];
        if (file) {
          let blob;
          try { btn.textContent = 'Preparing photo…'; blob = await resizeImage(file); btn.textContent = 'Saving…'; } catch { throw new Error("Couldn't open that photo. Take a screenshot of it and upload the screenshot instead, or save without a photo."); }
          if (!blob) throw new Error("Couldn't read that photo. Try a different one or save without it.");
          photo_path = await api.uploadPhoto(blob);
        }
        await api.insert('meals', { day, meal_type: f.get('meal_type'), description: f.get('description').trim(), calories: num(f.get('calories')), photo_path });
        closeSheet(); toast('Meal logged'); reportCounts(); renderFood();
      } catch (ex) { $('#meal-err', sheet).textContent = ex.message; btn.disabled = false; btn.textContent = 'Save meal'; }
    };
  });
}


// ============ PLAN: step ladder, workout days (videos), 30-day challenges, step challenges ============
// Daily step target: 7,000 in the week of Nov 30 2026, +1,000 every week, up to 15,000
const LADDER_START = '2026-11-30';
const weekIndex = (day) => Math.max(0, Math.floor((new Date(day + 'T12:00:00') - new Date(LADDER_START + 'T12:00:00')) / (7 * 864e5)));
const ladderTarget = (day) => Math.min(15000, 7000 + 1000 * weekIndex(day));
const weekMonday = (day) => { const d = new Date(day + 'T12:00:00'); const dow = (d.getDay() + 6) % 7; return addDays(day, -dow); };

// 3 workout days a week; pick any one video for the day. Weight days suggest going a little heavier each week.
const PROGRAM = [
  { key: 'strength', title: 'Full body strength', sub: 'Dumbbells · 30 min', weights: true, cal: 7, videos: [
    { id: 'GViX8riaHX4', title: '30 Min Full Body Dumbbell Workout', by: 'Caroline Girvan', min: 30 },
    { id: '2NbL_byl370', title: '30 Min Full Body Strength (Dumbbells)', by: 'Heather Robertson', min: 30 },
    { id: 'qbrHi6ddIeA', title: '30 Minute Full Body Sweat With Weights', by: 'Grow with Jo', min: 30 }] },
  { key: 'cardio', title: 'Cardio', sub: 'No equipment · 20–30 min', weights: false, cal: 9, videos: [
    { id: 'N-2MMkhBfm4', title: '2 Mile Fast Walk at Home', by: 'Grow with Jo', min: 25 },
    { id: 'zBTz636KeMA', title: '30 Min Full Body HIIT (No Equipment)', by: 'Heather Robertson', min: 30 },
    { id: 'H2U3HwAyBXg', title: '20 Min Full Body for Total Beginners', by: 'MadFit', min: 20 },
    { id: 'tNaoARG9E8w', title: '15 Min Jump Rope HIIT', by: 'MadFit', min: 15 }] },
  { key: 'lower', title: 'Legs, booty & core', sub: 'Dumbbells · 30 min', weights: true, cal: 7, videos: [
    { id: 'ccUElj0LB5A', title: '30 Min Booty / Leg Workout (Dumbbell)', by: 'MadFit', min: 30 },
    { id: 'Q3aYsLpAogA', title: 'Full Body HIIT With Weights · 30 Min', by: 'Heather Robertson', min: 30 },
    { id: 'T02SY6MT2gk', title: '15 Min Deep Core Workout', by: 'Chloe Ting', min: 15 }] }
];

// 30-day challenges: a little more each day, rest every 7th day
const REP_CHALLENGES = [
  { key: 'squat', title: 'Squat challenge', unit: 'squats', start: 20, step: 5, icon: 'dumbbell', video: null },
  { key: 'abs', title: 'Core / abs challenge', unit: 'sec plank', start: 20, step: 5, icon: 'zap', video: 'T02SY6MT2gk' },
  { key: 'skip', title: 'Skipping challenge', unit: 'skips', start: 100, step: 25, icon: 'activity', video: 'tNaoARG9E8w' }
];
const repFor = (c, n) => c.start + c.step * (n - 1);
const isRest = (n) => n % 7 === 0;

// Step challenges (the app checks most of them off by itself)
const STEP_CHALLENGES = [
  { key: 'diamond', emoji: '💎', title: 'Diamond Dash', goal: '15,000 steps in one day' },
  { key: 'rainbow', emoji: '🌈', title: 'Rainbow Route', goal: '2,000 steps every hour for 5 hours in a row' },
  { key: 'butterfly', emoji: '🦋', title: 'Butterfly Transformation', goal: '1,000 more steps than the day before, 7 days running' },
  { key: 'star', emoji: '⭐', title: 'Star Walker', goal: '50,000 steps this week' },
  { key: 'rhythm', emoji: '💃', title: 'Rhythm & Steps', goal: '5,000 steps dancing or working out', manual: true },
  { key: 'blossom', emoji: '🌺', title: 'Blossom Trail', goal: 'Walk 30 minutes a day for 7 days' },
  { key: 'limitless', emoji: '🚀', title: 'Limitless Steps', goal: '70,000 steps this week' },
  { key: 'sister', emoji: '👭', title: 'Sister Squad Step Race', goal: 'Teams of 2 race Mon–Fri' },
  { key: 'golden', emoji: '🏆', title: 'Golden Footprints', goal: '100,000 steps in two weeks' },
  { key: 'princess', emoji: '🎀', title: 'Princess Pace', goal: '9,000+ steps a day for 10 days in a row' },
  { key: 'sparkle', emoji: '🌟', title: 'Sparkle & Stride', goal: 'A scenic walk and 12,000 steps in a day', manual: true },
  { key: 'fearless', emoji: '💖', title: 'Fearless Females', goal: '15,000 steps plus a workout in one day' }
];

const isProg = (w) => w.category === 'Program';
// For anyone who sits most of the day: chair workouts and desk stretches (count as a workout too)
const SEATED = { key: 'seated', title: 'Seated & desk', sub: 'Chair · 10–20 min', weights: false, cal: 4, videos: [
  { id: '827v-7ymS78', title: 'Chair Cardio With Weights (Seated)', by: 'Caroline Jordan', min: 20 },
  { id: 'eB5SSpmkwFk', title: 'Seated Full Body Strength (Dumbbell)', by: 'Chair workout', min: 20 },
  { id: 'jRqIibThtHo', title: 'Seated Full Body Chair Pilates', by: 'Chair pilates', min: 20 },
  { id: 'SGsnssPHrxA', title: 'Chair Cardio for Beginners', by: 'Chair cardio', min: 20 },
  { id: 'vRQdJQ3Xhzk', title: '10 Min Desk Exercises & Stretches', by: 'Jessica Valant PT', min: 10 },
  { id: '9wdTHICztmQ', title: '10 Min Desk Posture Reset', by: 'Desk stretch', min: 10 },
  { id: 'ClDXU_xwGKo', title: '10 Min Office Stretch Break', by: 'Desk stretch', min: 10 }] };
const isChal = (w) => w.category === 'Challenge';
const noteKey = (w) => String(w.notes || '');

function stepChallengeStatus(c, uid, t, data) {
  const st = (d) => dayTotals(uid, d, data).steps;
  const days = (n, end = t) => Array.from({ length: n }, (_, i) => addDays(end, -i));
  const mon = weekMonday(t), week = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter(d => d <= t);
  const wos = data.wos.filter(w => w.user_id === uid);
  const runLen = (test) => { let best = 0, cur = 0; for (const d of days(60).reverse()) { cur = test(d) ? cur + 1 : 0; best = Math.max(best, cur); } let now = 0; for (const d of days(60)) { if (test(d)) now++; else if (d !== t) break; } return { best, now }; };
  switch (c.key) {
    case 'diamond': { const b = Math.max(...days(60).map(st)); return { done: b >= 15000, pct: Math.min(1, st(t) / 15000), txt: `${fmtInt(st(t))} / 15,000 today` }; }
    case 'star': case 'limitless': { const goal = c.key === 'star' ? 50000 : 70000, s = week.reduce((a, d) => a + st(d), 0); return { done: s >= goal, pct: Math.min(1, s / goal), txt: `${fmtInt(s)} / ${fmtInt(goal)} this week` }; }
    case 'golden': { const s = days(14).reduce((a, d) => a + st(d), 0); return { done: s >= 100000, pct: Math.min(1, s / 100000), txt: `${fmtInt(s)} / 100,000 in the last 14 days` }; }
    case 'princess': { const r = runLen(d => st(d) >= 9000); return { done: r.best >= 10, pct: Math.min(1, r.now / 10), txt: `${r.now} / 10 days in a row` }; }
    case 'butterfly': { const r = runLen(d => st(d) > 0 && st(d) >= st(addDays(d, -1)) + 1000); return { done: r.best >= 7, pct: Math.min(1, r.now / 7), txt: `${r.now} / 7 days up` }; }
    case 'blossom': { const walkMin = (d) => data.acts.filter(a => a.user_id === uid && a.day === d && a.source !== 'phone').reduce((s, a) => s + (+a.duration_min || 0), 0); const r = runLen(d => walkMin(d) >= 30); return { done: r.best >= 7, pct: Math.min(1, r.now / 7), txt: `${r.now} / 7 days · ${Math.round(walkMin(t))} min walked today` }; }
    case 'fearless': { const ok = (d) => st(d) >= 15000 && wos.some(w => w.day === d && !isChal(w)); const b = days(60).some(ok); return { done: b, pct: Math.min(1, st(t) / 15000) * (wos.some(w => w.day === t && !isChal(w)) ? 1 : 0.9), txt: `${fmtInt(st(t))} / 15,000 today · workout ${wos.some(w => w.day === t && !isChal(w)) ? '✓' : 'not yet'}` }; }
    case 'rhythm': { const b = wos.some(w => isChal(w) && noteKey(w) === 'sc:rhythm'); return { done: b, pct: b ? 1 : 0, txt: b ? 'Done!' : 'Tap "I did it" after a dance or workout session' }; }
    case 'sparkle': { const scenic = wos.find(w => isChal(w) && noteKey(w) === 'sc:sparkle'); const b = !!scenic && st(scenic.day) >= 12000; return { done: b, pct: scenic ? Math.min(1, st(scenic.day) / 12000) : Math.min(1, st(t) / 12000) * 0.9, txt: scenic ? `Scenic walk ✓ · ${fmtInt(st(scenic.day))} / 12,000 that day` : `${fmtInt(st(t))} / 12,000 today · tap "Scenic walk" when you do one` }; }
    case 'rainbow': {
      if (uid !== me.id) return { done: lsGet('squadfit-rainbow-' + uid) === '1', pct: 0, txt: '' };
      const mins = chipState?.minutes || {}; let best = 0;
      for (const m of Object.values(mins)) { const hrs = Array(24).fill(0); for (const [k, v] of Object.entries(m || {})) hrs[Math.floor(+k / 60)] += +v || 0; let cur = 0; for (const h of hrs) { cur = h >= 2000 ? cur + 1 : 0; best = Math.max(best, cur); } }
      if (best >= 5) lsSet('squadfit-rainbow-' + me.id, '1');
      const done = best >= 5 || lsGet('squadfit-rainbow-' + me.id) === '1';
      return { done, pct: Math.min(1, best / 5), txt: chipState ? `${best} / 5 hours in a row` : 'Needs the Android app (counts steps each hour)' };
    }
  }
  return { done: false, pct: 0, txt: '' };
}

// Sister Squad race: teams of 2 that change every week, Mon–Fri steps
function squadRace(t, data) {
  const ppl = [...profiles].sort((a, b) => a.username.localeCompare(b.username));
  if (ppl.length < 4) return null;
  const pairings = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  const pick = pairings[weekIndex(t) % 3], mon = weekMonday(t);
  const days = Array.from({ length: 5 }, (_, i) => addDays(mon, i)).filter(d => d <= t);
  return pick.map(team => { const mem = team.map(i => ppl[i]).filter(Boolean); return { mem, steps: mem.reduce((s, p) => s + days.reduce((a, d) => a + (hiddenFor(p) ? 0 : dayTotals(p.id, d, data).steps), 0), 0) }; });
}

// YouTube player inside the app (full screen allowed). When the video ends, the workout ticks itself off.
let ytApi = null;
const loadYT = () => ytApi ||= new Promise((res) => {
  if (window.YT?.Player) return res(window.YT);
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT); };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytApi = null; res(null); }; document.head.append(s);
  setTimeout(() => res(window.YT?.Player ? window.YT : null), 8000);
});
async function mountPlayer(box, id, onEnd) {
  const YT = await loadYT();
  if (!YT?.Player) { box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>`; return null; }
  box.innerHTML = '<div></div>';
  return new YT.Player(box.firstChild, { videoId: id, host: 'https://www.youtube-nocookie.com', playerVars: { playsinline: 1, rel: 0, modestbranding: 1, fs: 1 },
    events: { onStateChange: (e) => { if (e.data === 0) onEnd?.(); } } });
}
function openVideoOnly(id) {
  openSheet(`<div class="yt" id="yt-box"></div><p class="small muted" style="margin:8px 2px">Tap ⛶ on the video for full screen. <a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener" style="color:var(--accent)">Open in YouTube</a></p><button class="btn ghost block" id="yt-close">Close</button>`, async (sh) => {
    $('#yt-close', sh).onclick = closeSheet; await mountPlayer($('#yt-box', sh), id);
  });
}
function openWorkoutVideo(p, id, last, doneAlready) {
  const v = p.videos.find(x => x.id === id), mon = weekMonday(today());
  const sug = p.weights ? (last ? (last.day >= mon ? +last.weight : +last.weight + (+last.weight >= 15 ? 5 : 2.5)) : '') : '';
  openSheet(`<h3 style="margin-bottom:4px">${esc(p.title)}</h3><div class="muted small" style="margin-bottom:10px">${esc(v.title)} · ${esc(v.by)}</div>
    <div class="yt" id="yt-box"></div>
    <p class="small muted" style="margin:8px 2px">Tap ⛶ on the video for full screen. It ticks itself off when the video ends. <a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener" style="color:var(--accent)">Open in YouTube</a></p>
    ${p.weights ? `<label class="field"><span>Weight you used <span class="opt">lb, each hand</span></span><input id="wo-weight" type="number" inputmode="decimal" step="0.5" min="0" value="${sug}"></label>` : ''}
    <div class="err" id="wo-err"></div>
    <button class="btn primary block" id="wo-done">${ic('check', 16)} ${doneAlready ? 'Log it again' : 'Mark as done'}</button>
    <button class="btn ghost block" id="yt-close" style="margin-top:6px">Close</button>`, async (sh) => {
    let saved = false;
    const save = async (auto) => {
      if (saved) return; saved = true;
      const wt = p.weights ? num($('#wo-weight', sh)?.value) : null;
      try {
        await api.insert('workouts', { day: today(), category: 'Program', exercise: `${p.title} · ${v.by}`, weight: wt, weight_unit: 'lb', duration_min: v.min, calories: Math.round(v.min * p.cal), notes: `prog:${p.key}:${id}` });
        closeSheet(); reportCounts(); afterDailyTick(today());
      } catch (e) { saved = false; $('#wo-err', sh).textContent = e.message; }
    };
    $('#wo-done', sh).onclick = () => save(false);
    $('#yt-close', sh).onclick = closeSheet;
    await mountPlayer($('#yt-box', sh), id, () => save(true));
  });
}

// ============ ME ============
function renderMe() {
  const main = $('#main'), ps = privateStats || {};
  const g = goals[me.id];
  const lost = ps.start_weight_lb && ps.weight_lb ? ps.start_weight_lb - ps.weight_lb : null;
  main.innerHTML = `<div class="screen">
    ${demoBanner()}
    <div class="topbar"><h1>Me</h1></div>
    <div class="card"><div class="row">${avatar(me)}<div><div style="font-weight:700;font-size:18px">${esc(me.display_name)}</div></div></div></div>
    <div class="card"><h2>Profile <span class="muted small" style="font-weight:400">visible to the squad</span></h2>
      <form id="prof-form">
        <label class="field"><span>Name</span><input name="display_name" value="${esc(me.display_name)}" required maxlength="24"></label>
        <label class="field"><span>Color</span><div class="colors">${COLORS.map(c => `<button type="button" data-c="${c}" class="${c === me.color ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div></label>
        <button class="btn block">Save profile</button>
      </form></div>
    ${phoneStepsCard()}
    ${me.private_progress === undefined ? '' : `<div class="card"><h2>${tile('lock', 'purple')} Who sees my progress</h2>
      <label class="row" style="gap:12px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="priv-progress" ${me.private_progress ? 'checked' : ''} style="width:22px;height:22px;flex:none;margin-top:2px;accent-color:#ff2fa6">
        <span><b>Keep my progress private</b><br><span class="small muted">The squad won't see your steps, walks, workouts, food or goal %. The leaderboard only shows your place, like "Leading", never your numbers.</span></span></label>
    </div>`}
    <div class="card"><h2>${tile('lock', 'purple')} Private stats</h2>
      <div class="notice lock"><div>Only you can see this section. Friends only ever see your weight goal progress as a %.</div></div>
      ${g != null ? `<div style="margin-bottom:14px"><div class="row between"><b>Goal progress</b><b>${g}%</b></div><div class="bar"><i style="width:${g}%"></i></div>${lost != null ? `<div class="muted small" style="margin-top:6px">${lost >= 0 ? fmt1(lost) + ' lb lost' : fmt1(-lost) + ' lb gained'} · ${fmt1(Math.max(0, ps.weight_lb - ps.goal_weight_lb))} lb to go</div>` : ''}</div>` : ''}
      <button class="btn block" id="edit-private">Edit height, weight, age & goal</button>
      <button class="btn primary block" id="open-plan" style="margin-top:10px">${ic('clipboard', 16)} My plan & meal plan</button>
    </div>
    <div class="card">
      <button class="btn block" id="change-pic">${ic('camera', 16)} Change profile picture</button>
      ${me.avatar_url ? `<button class="btn ghost block" id="reset-pic">Use my original picture</button>` : ''}
      ${me.is_admin && mySquads ? `<button class="btn block" id="admin-squads">${ic('users', 16)} Squads & invites</button>` : ''}
      ${me.is_admin ? `<button class="btn block" id="admin-reset">${ic('lock', 16)} Reset someone's PIN</button>` : ''}
      <button class="btn block" id="change-pin">${ic('lock', 16)} Change PIN</button>
      <button class="btn block danger" id="logout" style="margin-top:6px">${ic('logout', 16)} Log out</button>
      ${DEMO ? '<button class="btn block ghost" id="reset-demo">Reset test data</button>' : ''}
    </div>
  </div>`;
  let color = me.color;
  $$('#prof-form .colors button').forEach(b => b.onclick = () => { $$('#prof-form .colors button').forEach(x => x.classList.remove('on')); b.classList.add('on'); color = b.dataset.c; });
  $('#prof-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const name = f.display_name.trim().replace(/\s+/g, ' ');
    if (slugName(name).length < 2) { toast('Please use at least 2 letters'); return; }
    const squadSlugs = [...new Set(Object.values(CFG.squads || { a: { names: CFG.squadNames || [] } }).flatMap(q => q.names || []))].map(slugName).filter(x => x !== me.username);
    if (squadSlugs.includes(slugName(name)) || profiles.some(p => p.id !== me.id && (slugName(p.display_name) === slugName(name) || p.username === slugName(name)))) { toast(`${name} belongs to someone else in the squad`); return; }
    await api.updateProfile({ display_name: name, color });
    me = await api.me(); await loadPeople(); toast('Profile saved'); renderMe();
  };
  $('#edit-private').onclick = () => openPrivateSheet(false);
  $('#open-plan').onclick = openPlanSheet;
  $('#change-pin').onclick = openPinSheet;
  $('#change-pic').onclick = openPicUpload;
  $('#reset-pic') && ($('#reset-pic').onclick = async () => { await api.updateProfile({ avatar_url: null }); me = await api.me(); await loadPeople(); toast('Back to your original picture'); renderMe(); });
  $('#admin-reset') && ($('#admin-reset').onclick = openAdminReset);
  $('#admin-squads') && ($('#admin-squads').onclick = openSquadsSheet);
  if ($('#priv-progress')) $('#priv-progress').onchange = async (e) => {
    const on = e.target.checked;
    try { await api.updateProfile({ private_progress: on }); me = await api.me(); await loadPeople(); toast(on ? 'Your progress is now private 🔒' : 'Your squad can see your progress again'); }
    catch (ex) { e.target.checked = !on; toast(/private_progress|column/i.test(ex.message) ? 'Run the private-progress update in Supabase first' : ex.message); }
  };
  $('#hc-sync') && ($('#hc-sync').onclick = async () => { await syncHealthConnect(true); renderMe(); });
  $('#chip-on') && ($('#chip-on').onclick = async () => {
    try { chipState = await nativePlugin('StepChip').start(); } catch { }
    if (chipOn()) { toast('All-day steps are on 💜'); await syncHealthConnect(true); }
    else toast('SquadFit needs the Physical activity permission. Phone Settings > Apps > SquadFit > Permissions.');
    renderMe();
  });
  $('#chip-battery') && ($('#chip-battery').onclick = async () => { try { await nativePlugin('StepChip').askBattery(); } catch { } setTimeout(async () => { await chipStatus(); renderMe(); }, 4000); });
  $('#remind-tg') && ($('#remind-tg').onchange = async (e) => { try { chipState = await nativePlugin('StepChip').setReminders({ enabled: e.target.checked }); } catch { } toast(e.target.checked ? 'Reminders on 🔔' : 'Reminders off'); });
  $('#chip-off') && ($('#chip-off').onclick = async () => { try { chipState = await nativePlugin('StepChip').stop(); } catch { } toast('All-day counting is off'); renderMe(); });
  $('#hc-settings') && ($('#hc-settings').onclick = () => nativeHealth()?.openHealthConnectSettings?.().catch(() => toast('Open Health Connect from your phone settings')));
  $('#clear-walks') && ($('#clear-walks').onclick = () => openSheet(`<h3>Clear my data</h3>
    <p class="small" style="margin-top:0">Choose what to delete. Only your own data is affected.</p>
    ${[['activities', 'Walks & runs (steps, miles)'], ['workouts', 'Workouts'], ['meals', 'Food diary & water'], ['private', 'Private details (height, weight, age, goal)']].map(([k, l]) =>
      `<label class="row" style="padding:10px 0;border-bottom:1px solid var(--line);gap:12px"><input type="checkbox" data-clr="${k}" style="width:22px;height:22px;accent-color:#ff2fa6"><span>${l}</span></label>`).join('')}
    <div class="row" style="gap:8px;margin:14px 0"><span class="small muted">From:</span>
      <select id="clr-when" style="flex:1"><option value="today">Today only</option><option value="all">All time</option></select></div>
    <div class="err" id="clr-err"></div>
    <button class="btn block" id="clr-next" style="background:var(--danger);color:#fff">Continue</button>
    <button class="btn ghost block" id="clr-no">Cancel</button>`, (sh) => {
    $('#clr-no', sh).onclick = closeSheet;
    $('#clr-next', sh).onclick = async () => {
      const picks = $$('[data-clr]', sh).filter(x => x.checked).map(x => x.dataset.clr);
      if (!picks.length) { $('#clr-err', sh).textContent = 'Tick at least one thing to clear.'; return; }
      const when = $('#clr-when', sh).value, rng = when === 'today' ? { from: today(), to: today() } : {};
      const found = {};
      for (const t of picks.filter(p => p !== 'private')) found[t] = await api.list(t, { userId: me.id, ...rng });
      const water = picks.includes('meals') ? (await api.listWater(when === 'today' ? rng : { from: '2000-01-01', to: '2100-01-01' })).filter(w => w.user_id === me.id && w.glasses) : [];
      const lines = [];
      if (found.activities) lines.push(`Walks & runs: ${found.activities.length}`);
      if (found.workouts) lines.push(`Workouts: ${found.workouts.length}`);
      if (found.meals) lines.push(`Meals: ${found.meals.length}, plus water for ${water.length} day${water.length === 1 ? '' : 's'}`);
      if (picks.includes('private')) lines.push('your private details and weight goal');
      // Step 2: confirm exactly what will go
      openSheet(`<h3>Are you sure?</h3>
        <p class="small" style="margin-top:0">You're about to permanently delete${when === 'today' ? ' from <b>today</b>' : ' from <b>all time</b>'}:</p>
        <ul class="small" style="line-height:1.7">${lines.map(l => `<li><b>${esc(l)}</b></li>`).join('')}</ul>
        <p class="small" style="color:var(--danger)">This can't be undone.</p>
        <div class="err" id="clr2-err"></div>
        <button class="btn block" id="clr-yes" style="background:var(--danger);color:#fff">Yes, delete it</button>
        <button class="btn ghost block" id="clr-back">No, keep my data</button>`, (sh2) => {
        $('#clr-back', sh2).onclick = closeSheet;
        $('#clr-yes', sh2).onclick = async (e) => {
          e.target.disabled = true; e.target.textContent = 'Deleting…';
          try {
            for (const [t, rows] of Object.entries(found)) for (const r of rows) { if (r.photo_path) await api.removePhoto(r.photo_path); await api.remove(t, r.id); }
            for (const w of water) await api.setWater(w.day, 0);
            if (picks.includes('private')) { await api.clearPrivate(); privateStats = null; await refreshGoals(); }
            closeSheet(); toast('Cleared'); render();
          } catch (ex) { $('#clr2-err', sh2).textContent = ex.message; e.target.disabled = false; e.target.textContent = 'Yes, delete it'; }
        };
      });
    };
  }));

  $('#logout').onclick = async () => { await api.signOut(); me = null; renderAuth(); };
  if ($('#reset-demo')) $('#reset-demo').onclick = () => { localStorage.removeItem('squadfit-demo-v4'); location.reload(); };
}
function phoneStepsCard() {
  const isAndroid = /android/i.test(navigator.userAgent), isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (chipState?.available) {
    const on = chipOn();
    return `<div class="card"><h2>${tile('shoe', 'green')} All-day steps</h2>
      ${on ? `<div class="notice" style="margin-bottom:10px">✅ SquadFit is counting your steps all day with your phone's step chip, even when the app is closed or the screen is locked. Car rides don't count.</div>
        <div class="row between" style="margin-bottom:12px"><b>Today</b><b>${fmtInt(chipState.today || 0)} steps</b></div>
        ${(() => { const ago = chipState.lastEvent ? Math.round((Date.now() - chipState.lastEvent) / 60000) : null;
          return `<div class="check">${ic(chipState.running ? 'check' : 'x', 14, { sw: 3 })} Counting ${chipState.running ? 'on' : 'stopped'} · last step seen ${ago == null ? 'not yet' : ago < 1 ? 'just now' : ago < 60 ? ago + ' min ago' : Math.round(ago / 60) + ' h ago'}${chipState.batteryOk === false ? ' · ⚠️ battery saver may stop it' : ''}</div>`; })()}
        <p class="muted small" style="margin-top:0">You'll see a quiet "steps today" note in your notifications. That's what keeps it counting. It starts again by itself if your phone restarts.</p>
        ${chipState.batteryOk === false ? `<div class="notice" style="margin-bottom:10px">Samsung may put SquadFit to sleep and stop the counting. Tap below, then choose <b>Allow</b>.</div><button class="btn block" id="chip-battery">Keep SquadFit counting (battery)</button>` : ''}
        <label class="row" style="gap:12px;align-items:flex-start;margin:4px 0 12px;cursor:pointer"><input type="checkbox" id="remind-tg" ${chipState.reminders !== false ? 'checked' : ''} style="width:22px;height:22px;flex:none;margin-top:2px;accent-color:#ff2fa6">
          <span><b>Reminders</b><br><span class="small muted">10am breakfast, 1pm lunch, 4pm today's challenge, 7pm dinner. Only if you haven't done it yet.</span></span></label>
        <button class="btn primary block" id="hc-sync">${ic('activity', 16)} Update my steps now</button>
        <button class="btn ghost block" id="chip-off">Turn off all-day counting</button>`
      : `${chipState.error ? `<p class="small" style="color:var(--danger)">Couldn't start counting: ${esc(chipState.error).slice(0, 140)}</p>` : ''}<p class="small" style="margin-top:0">Let SquadFit count your steps all day by itself, even when the app is closed. No Start button, no other app needed.</p>
        ${chipState.permission === false ? `<p class="muted small">When your phone asks, choose <b>Allow</b> for Physical activity (and notifications).</p>` : ''}
        <button class="btn primary block" id="chip-on">${ic('shoe', 16)} Turn on all-day steps</button>`}
    </div>`;
  }
  if (nativeHealth()) {
    let last = 0; try { last = +localStorage.getItem('squadfit-health-last') || 0; } catch { }
    return `<div class="card"><h2>${tile('shoe', 'green')} Phone steps</h2>
      ${CFG.androidAppUrl ? `<div class="notice" style="margin-bottom:10px">New: SquadFit can now count your steps all day by itself. <a href="${esc(CFG.androidAppUrl)}" style="color:var(--accent);font-weight:700">Update the app</a> to turn it on.</div>` : ''}
      <p class="small" style="margin-top:0">Your all-day steps come from <b>Health Connect</b> (the same count as Samsung Health or Google Fit), even when the app is closed or your phone is in your bag. They sync each time you open the app.</p>
      <div class="muted small" style="margin-bottom:10px">${last ? 'Last synced ' + new Date(last).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Not synced yet'}</div>
      <button class="btn primary block" id="hc-sync">${ic('activity', 16)} Sync steps now</button>
      <button class="btn ghost block" id="hc-settings">Health Connect settings</button>
      <p class="muted small">No steps showing? In Samsung Health: Settings > Health Connect > allow sharing Steps. Or install Google Fit and connect it to Health Connect.</p></div>`;
  }
  if (isAndroid && CFG.androidAppUrl) return `<div class="card"><h2>${tile('shoe', 'green')} Get accurate all-day steps</h2>
      <p class="small" style="margin-top:0">Install the SquadFit Android app to count steps automatically, even with the screen off or the phone in your bag.</p>
      <a class="btn primary block" href="${esc(CFG.androidAppUrl)}" style="text-decoration:none">Download the Android app</a></div>`;
  if (isIOS) return `<div class="card"><h2>${tile('shoe', 'green')} Get accurate all-day steps</h2>
      <p class="small" style="margin-top:0">Set up the free <b>SquadFit Steps</b> iPhone Shortcut to send your Apple Health step count here automatically. Ask Rush for the 5-minute setup steps.</p></div>`;
  return '';
}

function openPicUpload() {
  openSheet(`<h3>Change profile picture</h3>
    <p class="small" style="margin-top:0">This shows on your home screen, your login tile and next to your name for the squad.</p>
    <div class="photo-drop" id="pp-drop">${ic('camera', 26)}<b>Choose a photo</b><small>Take one or pick from your gallery</small><img id="pp-prev" alt=""></div>
    <input type="file" id="pp-file" accept="image/*,.heic,.heif" hidden>
    <div class="err" id="pp-err"></div>
    <button class="btn primary block" id="pp-save" disabled>Save picture</button>`, (sh) => {
    const fileIn = $('#pp-file', sh), drop = $('#pp-drop', sh);
    drop.onclick = () => fileIn.click();
    fileIn.onchange = () => { const f = fileIn.files[0]; if (f) { $('#pp-prev', sh).src = URL.createObjectURL(f); drop.classList.add('has'); $('#pp-save', sh).disabled = false; } };
    $('#pp-save', sh).onclick = async (e) => {
      const f = fileIn.files[0]; if (!f) return;
      e.target.disabled = true; e.target.textContent = 'Saving…';
      try {
        const url = await api.uploadAvatar(await resizeImage(f, 900));
        await api.updateProfile({ avatar_url: url });
        me = await api.me(); await loadPeople();
        closeSheet(); toast('Picture updated'); render();
      } catch (ex) { $('#pp-err', sh).textContent = ex.message; e.target.disabled = false; e.target.textContent = 'Save picture'; }
    };
  });
}

// Admin: rename squads and copy each squad's invite (its people never see the other squad)
function openSquadsSheet() {
  const site = location.origin + location.pathname.replace(/index\.html$/, '');
  const invite = (q) => `Join our SquadFit squad (${q.name}) 💜\n\n1. Download the app: ${CFG.androidAppUrl || site}\n2. Open it and enter this squad code: ${q.code}\n3. Pick your name, make a 4-digit PIN, done!\n\nOn an iPhone or computer, just open: ${site}?join=${q.code}`;
  const people = (id) => allProfiles.filter(p => squadMem?.some(m => m.squad_id === id && m.user_id === p.id)).map(p => esc(p.display_name)).join(', ') || 'No one yet';
  openSheet(`<h3>Squads & invites</h3>
    <p class="small muted" style="margin-top:0">Each squad only sees its own people (and you). You see both.</p>
    ${mySquads.map(q => `<div class="card" style="margin-bottom:12px">
      <label class="field"><span>Squad name</span><div class="row" style="gap:8px"><input data-name="${esc(q.id)}" value="${esc(q.name)}" maxlength="30"><button class="btn sm" data-save="${esc(q.id)}">Save</button></div></label>
      <div class="small"><b>Code:</b> ${esc(q.code || '')}</div>
      <div class="small muted" style="margin:4px 0 10px">${people(q.id)}</div>
      <button class="btn primary block sm" data-copy="${esc(q.id)}">${ic('copy', 14)} Copy invite for WhatsApp</button>
    </div>`).join('')}
    <button class="btn ghost block" id="sq-done">Done</button>`, (sh) => {
    $('#sq-done', sh).onclick = closeSheet;
    $$('[data-save]', sh).forEach(b => b.onclick = async () => {
      const v = $(`[data-name="${b.dataset.save}"]`, sh).value.trim();
      try { await api.renameSquad(b.dataset.save, v); mySquads = await api.mySquads(); toast('Squad renamed'); } catch (e) { toast(e.message); }
    });
    $$('[data-copy]', sh).forEach(b => b.onclick = async () => {
      const q = mySquads.find(x => x.id === b.dataset.copy), txt = invite(q);
      try { await navigator.clipboard.writeText(txt); toast('Invite copied. Paste it in WhatsApp'); }
      catch { if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else prompt('Copy this invite:', txt); }
    });
  });
}
function openAdminReset() {
  const others = allProfiles.filter(p => p.id !== me.id);
  openSheet(`<h3>Reset someone's PIN</h3>
    <p class="small" style="margin-top:0">Give them a temporary PIN. They log in with it, then change it in Me > Change PIN.</p>
    <label class="field"><span>Who?</span><select id="ar-who">${others.map(p => `<option value="${esc(p.username)}">${esc(p.display_name)}</option>`).join('')}</select></label>
    <label class="field"><span>Temporary PIN</span>${pinField('ar-pin')}</label>
    <div class="err" id="ar-err"></div>
    <button class="btn primary block" id="ar-save">Reset PIN</button>`, (sh) => {
    $('#ar-save', sh).onclick = async (e) => {
      const who = $('#ar-who', sh).value, pin = cleanPin($('[name=ar-pin]', sh).value), name = $('#ar-who', sh).selectedOptions[0]?.textContent;
      if (pin.length !== 4) { $('#ar-err', sh).textContent = 'The PIN must be 4 numbers.'; return; }
      e.target.disabled = true;
      try { await api.adminResetPin(who, pin); closeSheet(); toast(`${name}'s PIN is now ${pin}`); }
      catch (ex) { $('#ar-err', sh).textContent = ex.message; e.target.disabled = false; }
    };
  });
}

function openPinSheet() {
  openSheet(`<h3>Change PIN</h3>
    <form id="pin-form" autocomplete="off">
      <label class="field"><span>Current PIN</span>${pinField('old')}</label>
      <div class="grid2">
        <label class="field"><span>New PIN</span>${pinField('pin')}</label>
        <label class="field"><span>Confirm new PIN</span>${pinField('pin2')}</label>
      </div>
      <div class="err" id="pin-err"></div>
      <button class="btn primary block">Save new PIN</button>
    </form>`, (sheet) => {
    $('#pin-form', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const err = $('#pin-err', sheet); err.textContent = '';
      f.old = cleanPin(f.old); f.pin = cleanPin(f.pin); f.pin2 = cleanPin(f.pin2);
      if (f.pin.length !== 4) { err.textContent = 'Your new PIN must be exactly 4 numbers.'; return; }
      if (f.pin !== f.pin2) { err.textContent = "New PINs don't match."; return; }
      const btn = e.target.querySelector('button'); btn.disabled = true;
      try { await api.changePin(f.old, f.pin); closeSheet(); toast('PIN changed'); }
      catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    };
  });
}
async function openPlanSheet() {
  const t = today(), from = addDays(t, -13);
  const data = await loadRange(from, t, me.id);
  const mins = [...data.acts, ...data.wos].reduce((s, r) => s + (+r.duration_min || 0), 0) / 14;
  const p = buildPlan(privateStats, mins);
  const lock = `<div class="notice lock"><div>Only you can see your plan. It's worked out on your phone from your private stats and never shared.</div></div>`;
  if (p.missing) {
    openSheet(`<h3>My plan</h3>${lock}<p>To build your plan, add your <b>${p.missing.join(', ')}</b>.</p><button class="btn primary block" id="plan-edit">Add my details</button>`,
      (s) => $('#plan-edit', s).onclick = () => openPrivateSheet(false));
    return;
  }
  if (p.reached) {
    openSheet(`<h3>My plan</h3>${lock}<p>You've reached your goal weight! To maintain, aim for about <b>${fmtInt(p.tdee)} calories a day</b>. Set a new goal any time.</p>`);
    return;
  }
  let dayIdx = 0;
  const dayHtml = () => { const d = p.days[dayIdx];
    return d.meals.map(m => `<div class="item"><div class="grow"><span class="tag food">${m.type}</span><div class="t" style="font-weight:500">${esc(m.text)}</div></div><div class="muted small" style="white-space:nowrap">~${m.cal}</div></div>`).join('')
      + `<div class="row between small muted" style="padding:4px 2px"><span>Day total</span><b>~${fmtInt(d.total)} cal</b></div>`; };
  openSheet(`<h3>My plan</h3>${lock}
    ${p.goalTooLow ? `<div class="notice" style="background:#3b2a12;border-color:#7c5a1c;color:#fde68a"><div>Heads up: your goal is below the healthy range for your height (about ${p.minHealthy} lb or more). Consider adjusting it.</div></div>` : ''}
    <div class="stats" style="margin-bottom:14px">
      <div class="stat"><b>${fmtInt(p.target)}</b><span>calories / day</span></div>
      <div class="stat"><b>${p.rate} lb</b><span>per week</span></div>
      <div class="stat"><b>${p.weeks} wks</b><span>to lose ${p.toLose} lb</span></div>
    </div>
    ${p.timelineNote ? `<div class="notice" style="background:#3a2c12;border-color:#7c5a1c;color:#ffe3a3"><div>${esc(p.timelineNote)}</div></div>` : ''}
    <p class="small" style="margin-top:0">At this pace you could reach your goal around <b>${p.goalDate.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</b>. Based on your stats and your logged activity (${esc(p.activityLabel)}). Your body burns about ${fmtInt(p.tdee)} cal a day.${p.hitFloor ? ' Your target is set at the safe minimum, so moving more will speed things up more than eating less.' : ''}</p>
    <hr><b>7-day Jamaican meal plan</b>
    <div class="seg" id="plan-days" style="margin-top:10px">${p.days.map((_, i) => `<button data-i="${i}" class="${i === 0 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
    <div id="plan-day">${dayHtml()}</div>
    <hr><b>Simple swaps</b><ul class="small" style="padding-left:18px;line-height:1.5">${TIPS.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    <p class="muted small">Calories and dates are estimates. Most people see faster drops in the first weeks, then a steadier pace. If you have a health condition, are pregnant or take medication, check with your doctor before changing your diet.</p>`,
    (s) => $$('#plan-days button', s).forEach(b => b.onclick = () => { dayIdx = +b.dataset.i; $$('#plan-days button', s).forEach(x => x.classList.toggle('on', x === b)); $('#plan-day', s).innerHTML = dayHtml(); }));
}
function openPrivateSheet(isOnboarding) {
  const ps = privateStats || {};
  const ft = ps.height_in ? Math.floor(ps.height_in / 12) : '', inch = ps.height_in ? Math.round(ps.height_in % 12) : '';
  openSheet(`<h3>${isOnboarding ? 'Step 2 of 2 · Your private details' : 'Private stats'}</h3>
    <div class="notice lock"><div><b>Only you can see these.</b> Everything here is optional. Your weight is used to estimate calories burned. Friends see your goal progress as a % only, never your actual numbers.</div></div>
    <form id="priv-form">
      <div class="grid2">
        <label class="field"><span>Height (ft)</span><input name="ft" type="number" min="3" max="8" inputmode="numeric" value="${ft}"></label>
        <label class="field"><span>Height (in)</span><input name="in" type="number" min="0" max="11" inputmode="numeric" value="${inch}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Current weight (lb)</span><input name="weight_lb" type="number" step="0.1" min="50" inputmode="decimal" value="${ps.weight_lb ?? ''}"></label>
        <label class="field"><span>Age</span><input name="age" type="number" min="13" max="110" inputmode="numeric" value="${ps.age ?? ''}"></label>
      </div>
      <label class="field"><span>Gender</span><select name="gender">${['', 'Female', 'Male', 'Non-binary', 'Prefer not to say'].map(x => `<option value="${x}" ${x === (ps.gender || '') ? 'selected' : ''}>${x || '—'}</option>`).join('')}</select></label>
      <hr><b>Weight loss goal</b><div style="height:8px"></div>
      <div class="grid2">
        <label class="field"><span>Starting weight (lb)</span><input name="start_weight_lb" type="number" step="0.1" min="50" inputmode="decimal" value="${ps.start_weight_lb ?? ''}" placeholder="Same as current"></label>
        <label class="field"><span>Goal weight (lb)</span><input name="goal_weight_lb" type="number" step="0.1" min="50" inputmode="decimal" value="${ps.goal_weight_lb ?? ''}"></label>
      </div>
      <label class="field"><span>How long to reach your goal?</span><select name="goal_months">${[['', 'No deadline'], ['1', '1 month'], ['2', '2 months'], ['3', '3 months'], ['4', '4 months'], ['6', '6 months'], ['9', '9 months'], ['12', '1 year'], ['18', '18 months']].map(([v, l]) => `<option value="${v}" ${String(ps.goal_months ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small" style="margin-top:0">Update your current weight whenever you weigh in and your % updates.</p>
      <div class="err" id="priv-err"></div>
      <button class="btn primary block">${isOnboarding ? 'Finish' : 'Save'}</button>
      ${isOnboarding ? '<button type="button" class="btn ghost block" id="priv-skip">Skip for now</button>' : ''}
    </form>`, (sheet) => {
    $('#priv-skip', sheet) && ($('#priv-skip', sheet).onclick = closeSheet);
    $('#priv-form', sheet).onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const ftv = num(f.ft), inv = num(f.in);
      const obj = {
        height_in: ftv != null ? ftv * 12 + (inv || 0) : null,
        weight_lb: num(f.weight_lb), age: num(f.age), gender: f.gender || null,
        goal_weight_lb: num(f.goal_weight_lb), goal_months: num(f.goal_months),
        start_weight_lb: num(f.start_weight_lb) ?? (num(f.goal_weight_lb) ? num(f.weight_lb) : null)
      };
      if (obj.goal_weight_lb && !obj.weight_lb) { $('#priv-err', sheet).textContent = 'Add your current weight to track a goal.'; return; }
      if (obj.goal_weight_lb && obj.start_weight_lb && obj.goal_weight_lb >= obj.start_weight_lb) { $('#priv-err', sheet).textContent = 'Goal weight should be below your starting weight.'; return; }
      await api.savePrivate(obj);
      privateStats = await api.getPrivate(); await refreshGoals();
      closeSheet(); toast('Saved privately'); render();
    };
  });
}

// Safety net: never fail silently (e.g. no signal while saving)
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  const msg = String(e.reason?.message || e.reason || '');
  toast(/fetch|network|load failed|offline/i.test(msg) || !navigator.onLine ? 'No connection. Check your signal and try again.' : 'Something went wrong. Please try again.');
});
window.addEventListener('offline', () => toast('You are offline. Changes won\'t save until you reconnect.'));

boot();
