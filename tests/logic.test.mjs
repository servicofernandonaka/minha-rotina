import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

// Semana de seg 28/12/2026 a dom 03/01/2027
const at = (d, t) => new Date(`${d}T${t}:00`);
const item = (s, d, act) => L.itemsFor(s, d).find((i) => i.act === act);

test('semana padrão: treinos e descanso', () => {
  const s = L.defaultState();
  assert.equal(item(s, '2026-12-28', 'teclado').time, '16:10');
  assert.equal(item(s, '2026-12-30', 'canto').min, 10);
  assert.deepEqual(L.itemsFor(s, '2026-12-29'), []);
  assert.deepEqual(L.itemsFor(s, '2027-01-01'), []);
  assert.equal(item(s, '2027-01-03', 'teclado').flex, true);
});
test('semana vai de segunda a domingo e atravessa o ano', () => {
  assert.equal(L.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(L.weekStart('2026-12-28'), '2026-12-28');
});
test('o dia vira às 3h', () => {
  assert.equal(L.today(at('2027-01-01', '00:20')), '2026-12-31');
  assert.equal(L.today(at('2027-01-01', '03:00')), '2027-01-01');
});
test('fiz conta na semana e pode ser desfeito', () => {
  const s = L.defaultState();
  L.done(s, item(s, '2026-12-28', 'teclado'), '2026-12-28');
  assert.equal(L.counts(s, '2026-12-28').teclado, 1);
  assert.equal(L.counts(s, '2027-01-04').teclado, 0);
  L.undo(s, item(s, '2026-12-28', 'teclado').id);
  assert.equal(L.counts(s, '2026-12-28').teclado, 0);
});
test('opções: só sábado e domingo às 16h, nunca no passado', () => {
  const s = L.defaultState();
  const o = (d, t, act) => L.options(s, item(s, d, act), at(d, t)).map((x) => x.date);
  assert.deepEqual(o('2026-12-28', '16:20', 'teclado'), ['2027-01-02', '2027-01-03']);
  assert.deepEqual(o('2027-01-02', '09:00', 'corpo'), ['2027-01-02', '2027-01-03']);
  assert.deepEqual(o('2027-01-02', '17:00', 'corpo'), ['2027-01-03']);
  assert.deepEqual(o('2027-01-03', '16:05', 'teclado'), []);
});
test('domingo de manhã não oferece o próprio horário', () => {
  const s = L.defaultState();
  assert.deepEqual(L.options(s, item(s, '2027-01-03', 'teclado'), at('2027-01-03', '10:00')), []);
});
test('remarcado sai de um dia, entra no outro, e desfazer o fiz mantém a remarcação', () => {
  const s = L.defaultState();
  const canto = item(s, '2026-12-30', 'canto');
  L.move(s, canto, { date: '2027-01-02', time: '16:00' });
  assert.equal(item(s, '2026-12-30', 'canto'), undefined);
  const m = item(s, '2027-01-02', 'canto');
  assert.equal(m.status, 'movido');
  L.done(s, m, '2027-01-02');
  assert.equal(L.counts(s, '2026-12-28').canto, 1);
  L.undo(s, m.id);
  assert.equal(item(s, '2027-01-02', 'canto').status, 'movido');
});
test('dispensado some das pendências', () => {
  const s = L.defaultState();
  L.skip(s, item(s, '2026-12-28', 'teclado'));
  assert.equal(L.pending(s, '2026-12-28').length, 0);
});
test('mudar a semana padrão preserva o histórico', () => {
  const s = L.defaultState();
  L.done(s, item(s, '2026-12-28', 'teclado'), '2026-12-28');
  s.plan = [];
  assert.equal(L.counts(s, '2026-12-28').teclado, 1);
  assert.equal(item(s, '2026-12-28', 'teclado').status, 'fiz');
});
test('tênis no sábado conta como corpo e resolve o corpo do dia', () => {
  const s = L.defaultState();
  L.addExtra(s, 'tenis', '2027-01-02');
  const c = L.counts(s, '2026-12-28');
  assert.equal(c.tenis, 1); assert.equal(c.corpo, 1);
  assert.equal(L.pending(s, '2027-01-02').length, 0);
  L.addExtra(s, 'tenis', '2026-12-31');
  assert.equal(L.counts(s, '2026-12-28').corpo, 1);
});
test('no domingo dá para registrar o que faltou no lugar do teclado', () => {
  const s = L.defaultState();
  L.done(s, item(s, '2027-01-03', 'teclado'), '2027-01-03', 'canto');
  const c = L.counts(s, '2026-12-28');
  assert.equal(c.canto, 1); assert.equal(c.teclado, 0);
});
test('próximo treino pula os dias de descanso', () => {
  const s = L.defaultState();
  assert.equal(L.next(s, '2027-01-01').date, '2027-01-02');
  s.plan = [];
  assert.equal(L.next(s, '2027-01-01'), null);
});
test('exportar e importar devolve o mesmo; inválido dá erro', () => {
  const s = L.defaultState();
  L.done(s, item(s, '2026-12-28', 'teclado'), '2026-12-28');
  L.addExtra(s, 'tenis', '2027-01-02');
  assert.deepEqual(L.validate(JSON.parse(JSON.stringify(s))), s);
  const bad = [null, {}, [], { ...s, plan: [{ id: 'x', day: 9, time: '16:00', act: 'canto', min: 5 }] },
    { ...s, extras: [{ id: '"><img>', date: '2027-01-02', act: 'canto' }] },
    { ...s, marks: { a: { status: 'fiz', act: 'nada', date: '2027-01-02' } } }];
  for (const b of bad) assert.throws(() => L.validate(b));
});
