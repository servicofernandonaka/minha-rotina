// Regras do app, sem tela e sem armazenamento.
// marks[id]: o que aconteceu com um treino previsto. O id é "data|treino da semana padrão".
// Guarda cópia da atividade para que mudar a semana padrão não altere o histórico.

export const ACTS = {
  teclado: { name: 'Teclado', icon: '🎹' },
  canto: { name: 'Canto', icon: '🎤' },
  corpo: { name: 'Corpo', icon: '💪' },
  tenis: { name: 'Tênis', icon: '🎾' },
};
export const DAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const ALTERNATIVES = [{ offset: 5, time: '16:00' }, { offset: 6, time: '16:00' }]; // sáb e dom
const DAY_TURNS_AT = 3; // horas: treino que termina depois da meia-noite ainda é do dia anterior

export function defaultState() {
  return {
    v: 1,
    plan: [
      { id: 'seg', day: 1, time: '16:10', act: 'teclado', min: 20, flex: false },
      { id: 'qua', day: 3, time: '17:35', act: 'canto', min: 10, flex: false },
      { id: 'qui', day: 4, time: '21:00', act: 'tenis', min: 180, flex: false },
      { id: 'sab', day: 6, time: '09:00', act: 'corpo', min: 40, flex: false },
      { id: 'dom', day: 0, time: '16:00', act: 'teclado', min: 20, flex: true },
    ],
    goals: { teclado: 2, canto: 1, corpo: 1, tenis: 1 },
    marks: {},
    extras: [],
  };
}

// ---------- datas ("AAAA-MM-DD", horário local) ----------
const p2 = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const toDate = (key) => new Date(`${key}T12:00:00`);
export const weekday = (key) => toDate(key).getDay();
export function addDays(key, n) {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}
export const weekStart = (key) => addDays(key, -((weekday(key) + 6) % 7));
export function today(now = new Date()) {
  const key = keyOf(now);
  return now.getHours() < DAY_TURNS_AT ? addDays(key, -1) : key;
}

// ---------- treinos de um dia ----------
export function itemsFor(state, date) {
  const items = [];
  for (const p of state.plan) {
    const id = `${date}|${p.id}`;
    if (p.day === weekday(date) && !state.marks[id]) {
      items.push({ id, date, time: p.time, act: p.act, min: p.min, flex: p.flex, status: 'previsto' });
    }
  }
  for (const [id, m] of Object.entries(state.marks)) {
    if (m.date === date) items.push({ id, ...m });
  }
  for (const x of state.extras) {
    if (x.date === date) items.push({ ...x, time: '', min: 0, flex: false, status: 'extra' });
  }
  return items.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}
const isDone = (i) => i.status === 'fiz' || i.status === 'extra';
const isSaturdayTennis = (i) => i.act === 'tenis' && weekday(i.date) === 6;

export function pending(state, date) {
  const items = itemsFor(state, date);
  const covered = items.some((i) => isDone(i) && isSaturdayTennis(i));
  return items.filter((i) => (i.status === 'previsto' || i.status === 'movido') && !(covered && i.act === 'corpo'));
}
export const finished = (state, date) => itemsFor(state, date).filter(isDone);

export function next(state, date) {
  for (let n = 1; n <= 14; n++) {
    const first = pending(state, addDays(date, n))[0];
    if (first) return first;
  }
  return null;
}

export function counts(state, start) {
  const c = Object.fromEntries(Object.keys(ACTS).map((a) => [a, 0]));
  for (let n = 0; n < 7; n++) {
    for (const i of finished(state, addDays(start, n))) {
      c[i.act]++;
      if (isSaturdayTennis(i)) c.corpo++;
    }
  }
  return c;
}

// ---------- ações ----------
export function options(state, item, now = new Date()) {
  const nowText = `${keyOf(now)} ${p2(now.getHours())}:${p2(now.getMinutes())}`;
  const start = weekStart(item.date);
  return ALTERNATIVES
    .map((a) => ({ date: addDays(start, a.offset), time: a.time }))
    .filter((o) => `${o.date} ${o.time}` > nowText && !(o.date === item.date && o.time === item.time))
    .map((o) => ({ ...o, busy: pending(state, o.date).filter((i) => i.id !== item.id) }));
}
function mark(state, item, change) {
  const { id, date, time, act, min, flex, status } = item;
  const prev = status === 'movido' ? { status, date, time, act, min, flex, prev: null } : null;
  state.marks[id] = { status, date, time, act, min, flex, prev, ...change };
}
export const done = (state, item, date, act = item.act) => mark(state, item, { status: 'fiz', date, act });
export const skip = (state, item) => mark(state, item, { status: 'dispensado' });
export const move = (state, item, to) => mark(state, item, { status: 'movido', date: to.date, time: to.time });

export function undo(state, id) {
  const m = state.marks[id];
  if (m?.prev) state.marks[id] = m.prev;
  else delete state.marks[id];
  state.extras = state.extras.filter((x) => x.id !== id);
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function addExtra(state, act, date) {
  const x = { id: newId(), date, act };
  state.extras.push(x);
  return x.id;
}

// ---------- conferência de dados salvos ou importados ----------
export function validate(o) {
  const need = (ok) => { if (!ok) throw new Error('Arquivo inválido'); };
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const act = (x) => typeof x === 'string' && Object.hasOwn(ACTS, x);
  const time = (x) => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
  const date = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !isNaN(toDate(x)) && keyOf(toDate(x)) === x;
  const id = (x) => typeof x === 'string' && /^[\w-]{1,40}$/.test(x);

  need(isObj(o) && o.v === 1 && Array.isArray(o.plan) && isObj(o.goals) && isObj(o.marks) && Array.isArray(o.extras));
  const plan = o.plan.map((p) => {
    need(isObj(p) && id(p.id) && int(p.day, 0, 6) && time(p.time) && act(p.act) && int(p.min, 1, 600));
    return { id: p.id, day: p.day, time: p.time, act: p.act, min: p.min, flex: p.flex === true };
  });
  const goals = {};
  for (const a of Object.keys(ACTS)) { need(int(o.goals[a], 0, 14)); goals[a] = o.goals[a]; }
  const readMark = (m, depth) => {
    need(isObj(m) && ['fiz', 'movido', 'dispensado'].includes(m.status) && date(m.date) && time(m.time) && act(m.act) && int(m.min, 1, 600));
    return { status: m.status, date: m.date, time: m.time, act: m.act, min: m.min, flex: m.flex === true,
      prev: m.prev && depth ? readMark(m.prev, depth - 1) : null };
  };
  const marks = {};
  for (const [k, m] of Object.entries(o.marks)) {
    const [d, pid, rest] = k.split('|');
    need(date(d) && id(pid) && rest === undefined);
    marks[k] = readMark(m, 1);
  }
  const extras = o.extras.map((x) => {
    need(isObj(x) && id(x.id) && date(x.date) && act(x.act));
    return { id: x.id, date: x.date, act: x.act };
  });
  return { v: 1, plan, goals, marks, extras };
}
