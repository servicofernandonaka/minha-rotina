import * as L from './logic.js';

const KEY = 'minha-rotina';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let canSave = true;
let state = load();
let tab = 'hoje';
let shownWeek = null; // null = semana atual
let sheetItem = null;

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { canSave = false; }
  if (!raw) return L.defaultState();
  try { return L.validate(JSON.parse(raw)); } catch {
    try { localStorage.setItem(`${KEY}-copia`, raw); } catch { /* sem espaço para a cópia */ }
    return L.defaultState();
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); canSave = true; } catch { canSave = false; }
  render();
}

// ---------- textos ----------
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clock = (t) => { const [h, m] = t.split(':'); return `${+h}h${m === '00' ? '' : m}`; };
const length = (n) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)}h${n % 60 ? String(n % 60).padStart(2, '0') : ''}`);
const dayMonth = (k) => `${+k.slice(8)}/${+k.slice(5, 7)}`;
const dayName = (k) => L.DAYS[L.weekday(k)];
const actName = (a) => `${L.ACTS[a].icon} ${L.ACTS[a].name}`;

// ---------- telas ----------
function viewHoje() {
  const t = L.today();
  const todo = L.pending(state, t);
  const did = L.finished(state, t);
  const planned = state.plan.some((x) => x.day === L.weekday(t));
  const nxt = L.next(state, t);
  const nextText = nxt ? `Próximo: ${dayName(nxt.date)}, ${clock(nxt.time)}, ${L.ACTS[nxt.act].name}.` : 'Nenhum treino previsto.';
  let html = `<h1><small>${cap(dayName(t))}, ${dayMonth(t)}</small>Hoje</h1>`;

  if (todo.length) {
    const i = todo[0];
    html += `<section class="now" data-act="${i.act}"><div class="icon" aria-hidden="true">${L.ACTS[i.act].icon}</div>
      <h2>${L.ACTS[i.act].name}</h2><p class="when">${clock(i.time)} · ${length(i.min)}</p>
      <button class="main" data-a="done" data-id="${esc(i.id)}">Fiz</button>`;
    if (i.flex) {
      const c = L.counts(state, L.weekStart(t));
      for (const a of Object.keys(L.ACTS)) {
        if (a !== i.act && c[a] < state.goals[a]) html += `<button class="other" data-a="done" data-id="${esc(i.id)}" data-v="${a}">Fiz ${L.ACTS[a].name.toLowerCase()}, que faltava</button>`;
      }
    }
    html += `<button class="soft" data-a="cant" data-id="${esc(i.id)}">Hoje não deu</button></section>`;
    if (todo.length > 1) {
      html += `<h2>Depois</h2><ul class="rows">${todo.slice(1).map((x) => `<li><span class="grow">${actName(x.act)}<br><span class="muted">${clock(x.time)} · ${length(x.min)}</span></span>
        <button class="link" data-a="cant" data-id="${esc(x.id)}">Não deu</button><button class="link" data-a="done" data-id="${esc(x.id)}">Fiz</button></li>`).join('')}</ul>`;
    }
  } else {
    const title = did.length ? 'Feito por hoje' : planned ? 'Hoje está livre' : 'Hoje é descanso';
    html += `<section class="rest"><h2>${title}</h2><p>${nextText}</p></section>`;
  }
  if (did.length) {
    html += `<h2>Feito</h2><ul class="rows">${did.map((x) => `<li><span class="grow">${actName(x.act)}</span><button class="link" data-a="undo" data-id="${esc(x.id)}">Desfazer</button></li>`).join('')}</ul>`;
  }
  return `${html}<button class="wide" data-a="extra">Fiz outra coisa</button>`;
}

function viewSemana() {
  const t = L.today();
  const cur = L.weekStart(t);
  const start = shownWeek ?? cur;
  const c = L.counts(state, start);
  const days = Array.from({ length: 7 }, (_, n) => L.addDays(start, n));
  const title = start === cur ? 'Esta semana' : `Semana de ${dayMonth(start)}`;
  return `<h1><small>${dayMonth(days[0])} a ${dayMonth(days[6])}</small>${title}</h1>
    <div class="week">${days.map((d) => {
      const marks = [...L.finished(state, d).map((i) => [i, true]), ...(d >= t ? L.pending(state, d).map((i) => [i, false]) : [])];
      return `<div class="day${d === t ? ' today' : ''}"><b>${dayName(d).slice(0, 3)}</b><em>${+d.slice(8)}</em>${marks.map(([i, on]) =>
        `<span class="${on ? 'on' : ''}" data-act="${i.act}" role="img" aria-label="${L.ACTS[i.act].name}, ${on ? 'feito' : 'previsto'}">${L.ACTS[i.act].icon}</span>`).join('')}</div>`;
    }).join('')}</div>
    <div class="weeknav"><button data-a="week" data-v="-7">Semana anterior</button><button data-a="week" data-v="7" ${start >= cur ? 'disabled' : ''}>Próxima</button></div>
    <h2>Metas</h2><ul class="rows">${Object.keys(L.ACTS).filter((a) => state.goals[a] || c[a]).map((a) =>
      `<li data-act="${a}"><span class="grow">${actName(a)}<br><span class="muted">${c[a]} de ${state.goals[a]}</span></span><span class="dots" aria-hidden="true">${
        Array.from({ length: Math.max(state.goals[a], c[a]) }, (_, n) => `<i class="${n < c[a] ? 'on' : ''}"></i>`).join('')}</span></li>`).join('')}</ul>`;
}

const opts = (pairs, sel) => pairs.map(([v, n]) => `<option value="${v}" ${String(v) === String(sel) ? 'selected' : ''}>${n}</option>`).join('');
const actOpts = (sel) => opts(Object.keys(L.ACTS).map((a) => [a, L.ACTS[a].name]), sel);
const MON_FIRST = [1, 2, 3, 4, 5, 6, 0];

function viewAjustes() {
  const plan = [...state.plan].sort((a, b) => MON_FIRST.indexOf(a.day) - MON_FIRST.indexOf(b.day) || a.time.localeCompare(b.time));
  return `<h1>Ajustes</h1>
    <h2>Metas por semana</h2><ul class="rows">${Object.keys(L.ACTS).map((a) => `<li><span class="grow">${actName(a)}</span><span class="step">
      <button data-a="goal" data-id="${a}" data-v="-1" aria-label="Diminuir ${L.ACTS[a].name}">−</button><output>${state.goals[a]}</output>
      <button data-a="goal" data-id="${a}" data-v="1" aria-label="Aumentar ${L.ACTS[a].name}">+</button></span></li>`).join('')}</ul>
    <h2>Semana padrão</h2>
    <p class="muted">Mudar aqui não muda os avisos do Google Agenda.</p>
    ${plan.map((p) => `<div class="slot" data-plan="${esc(p.id)}">
      <label>Treino<select data-f="act">${actOpts(p.act)}</select></label>
      <label>Dia<select data-f="day">${opts(MON_FIRST.map((d) => [d, cap(L.DAYS[d])]), p.day)}</select></label>
      <label>Hora<input type="time" data-f="time" value="${p.time}"></label>
      <label>Minutos<input type="number" inputmode="numeric" min="1" max="600" data-f="min" value="${p.min}"></label>
      <button class="link" data-a="del" data-id="${esc(p.id)}">Remover</button></div>`).join('')}
    <button class="wide" data-a="add">Adicionar treino</button>
    <h2>Seus dados</h2>
    <p class="muted">Ficam só neste aparelho. Salve uma cópia antes de trocar de celular.</p>
    ${canSave ? '' : '<p><b>Este navegador não está deixando salvar. Saia do modo anônimo ou libere espaço.</b></p>'}
    <button class="wide" data-a="export">Salvar uma cópia</button>
    <button class="wide" data-a="import">Restaurar uma cópia</button>`;
}

function render() {
  $('#view').innerHTML = { hoje: viewHoje, semana: viewSemana, ajustes: viewAjustes }[tab]();
  document.querySelectorAll('nav button').forEach((b) => {
    if (b.dataset.v === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

// ---------- avisos e folhas ----------
let toastTimer;
function toast(text, undo) {
  if (!canSave) { text = 'Não consegui salvar neste navegador.'; undo = null; }
  const el = $('#toast');
  el.innerHTML = `<span>${esc(text)}</span>`;
  if (undo) {
    const b = document.createElement('button');
    b.textContent = 'Desfazer';
    b.onclick = () => { undo(); el.classList.remove('show'); save(); };
    el.append(b);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 6000);
}
function sheet(html) {
  $('#sheet').innerHTML = `${html}<button class="close" data-a="close">Voltar</button>`;
  if (!$('#sheet').open) $('#sheet').showModal();
}
// Mudança que pode ser desfeita voltando ao estado anterior
function change(fn, text) {
  const before = structuredClone(state);
  fn();
  save();
  toast(text, () => { state = before; });
}

const find = (id) => L.pending(state, L.today()).find((i) => i.id === id);
const actions = {
  tab(d) { tab = d.v; shownWeek = null; render(); scrollTo(0, 0); },
  week(d) { shownWeek = L.addDays(shownWeek ?? L.weekStart(L.today()), +d.v); render(); },
  done(d) {
    const i = find(d.id);
    if (!i) return render();
    change(() => L.done(state, i, L.today(), d.v || i.act), `${L.ACTS[d.v || i.act].name}: feito!`);
  },
  undo(d) { L.undo(state, d.id); save(); },
  cant(d) {
    const i = find(d.id);
    if (!i) return render();
    sheetItem = i;
    const o = L.options(state, i);
    sheet(`<h2>Tudo bem.</h2><p class="muted">${o.length ? `Quer passar ${L.ACTS[i.act].name.toLowerCase()} para outro horário?` : 'Não há outro horário livre nesta semana. A próxima começa do zero.'}</p>
      ${o.map((x) => `<button data-a="move" data-id="${x.date}" data-v="${x.time}">${x.date === L.today() ? 'Hoje' : cap(dayName(x.date))}, ${clock(x.time)}${
        x.busy.length ? `<small>Já tem ${x.busy.map((b) => `${L.ACTS[b.act].name.toLowerCase()} às ${clock(b.time)}`).join(' e ')}</small>` : ''}</button>`).join('')}
      <button data-a="skip">Deixar para a semana que vem</button>`);
  },
  move(d) {
    $('#sheet').close();
    change(() => L.move(state, sheetItem, { date: d.id, time: d.v }), `Passou para ${d.id === L.today() ? 'hoje' : dayName(d.id)}, ${clock(d.v)}.`);
  },
  skip() { $('#sheet').close(); change(() => L.skip(state, sheetItem), 'Combinado, fica para a próxima.'); },
  extra() {
    const t = L.today();
    const days = [];
    for (let k = t; k >= L.weekStart(t) || days.length < 2; k = L.addDays(k, -1)) days.push(k);
    sheet(`<h2>O que você fez?</h2><label class="muted">Quando<select id="when">${opts(days.map((k, n) => [k, n === 0 ? 'Hoje' : n === 1 ? 'Ontem' : `${cap(dayName(k))}, ${dayMonth(k)}`]), t)}</select></label>
      ${Object.keys(L.ACTS).map((a) => `<button data-a="log" data-v="${a}">${actName(a)}</button>`).join('')}`);
  },
  log(d) {
    const day = $('#when').value;
    $('#sheet').close();
    // Se era um treino previsto para aquele dia, marca o próprio previsto
    const planned = L.pending(state, day).find((i) => i.act === d.v);
    change(() => (planned ? L.done(state, planned, day) : L.addExtra(state, d.v, day)), `${L.ACTS[d.v].name}: anotado!`);
  },
  close() { $('#sheet').close(); },
  goal(d) { state.goals[d.id] = Math.min(14, Math.max(0, state.goals[d.id] + +d.v)); save(); refocus(d); },
  add() {
    state.plan.push({ id: L.newId(), day: 6, time: '10:00', act: 'corpo', min: 20, flex: false });
    save();
    toast('Treino adicionado no sábado, 10h.');
  },
  del(d) { change(() => { state.plan = state.plan.filter((p) => p.id !== d.id); }, 'Treino removido.'); },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
    a.download = `minha-rotina-${L.today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  },
  import() { $('#file').click(); },
};
function refocus(d) {
  document.querySelector(`[data-a="${d.a}"][data-id="${d.id}"][data-v="${d.v}"]`)?.focus();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b) actions[b.dataset.a]({ ...b.dataset });
  else if (e.target === $('#sheet')) $('#sheet').close();
});
document.addEventListener('change', (e) => {
  const f = e.target.dataset.f;
  if (!f) return;
  const p = state.plan.find((x) => x.id === e.target.closest('[data-plan]').dataset.plan);
  const v = e.target.value;
  const ok = f === 'min' ? Number.isInteger(+v) && +v >= 1 && +v <= 600 : v !== '';
  if (!ok) { e.target.value = p[f]; return toast(f === 'min' ? 'Use de 1 a 600 minutos.' : 'Escolha um horário.'); }
  p[f] = f === 'min' || f === 'day' ? +v : v;
  try { localStorage.setItem(KEY, JSON.stringify(state)); canSave = true; } catch { canSave = false; }
  toast('Salvo.'); // sem redesenhar, para não tirar o campo do lugar durante a edição
});
$('#file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const incoming = L.validate(JSON.parse(await file.text()));
    change(() => { state = incoming; }, 'Cópia restaurada.');
  } catch { toast('Este arquivo não é uma cópia do Minha Rotina. Nada mudou.'); }
});

// O dia pode virar com o app aberto
let lastDay = L.today();
function checkDay() {
  if (L.today() === lastDay) return;
  lastDay = L.today();
  if ($('#sheet').open) $('#sheet').close();
  if (tab !== 'ajustes') render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
setInterval(checkDay, 60000);

render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
