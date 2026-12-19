'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../app/model.js');
const catalog = require('../data/catalog.json');

const ix = M.index(catalog);
const profile = (over = {}) => ({ name: 't', level: 200, progress: {}, owned: {}, souls: {}, almanax: {}, ...over });

test('critQuestIds extrai quests de Qf= e QF> do critério', () => {
  const q = { criterion: 'Ps=1&Pa=70&PL>169&QF>333,0' };
  assert.deepEqual(M.critQuestIds(q), [333]);
  assert.deepEqual(M.critQuestIds({ criterion: 'Pr=4&QF>120,0&Pa>79' }), [120]);
  assert.deepEqual(M.critQuestIds({ criterion: 'Qf=421' }), [421]);
  assert.deepEqual(M.critQuestIds({ criterion: '' }), []);
  assert.deepEqual(M.critQuestIds(null), []);
});

test('allPrereqs une need.quests e critérios sem duplicar', () => {
  const q = { need: { quests: [5, 7] }, criterion: 'Qf=5&QF>9,0' };
  assert.deepEqual(M.allPrereqs(q), [5, 7, 9]);
});

test('quests de alinhamento reais usam critérios como pré-requisito', () => {
  const q318 = ix.quests.get(318);
  assert.ok(M.allPrereqs(q318).includes(333), 'O culpado ideal exige O Subterfúgio do Chifre');
  const q421 = ix.quests.get(421);
  assert.ok(M.allPrereqs(q421).includes(120), 'Campeão Prodigioso exige Cavaleiro da Esperança');
});

test('status fica locked até pré-requisito de critério ser concluído', () => {
  const p = profile();
  const q318 = ix.quests.get(318);
  assert.equal(M.status(p, q318, ix), 'locked');
  p.progress['333'] = { done: true, objectives: {} };
  assert.equal(M.status(p, q318, ix), 'ready');
});

test('plan ordena respeitando pré-requisitos implícitos', () => {
  const plan = M.plan([318, 333], ix);
  const ids = plan.sorted.map(q => q.id);
  assert.ok(ids.indexOf(333) < ids.indexOf(318));
  assert.ok(plan.missing.length === 0);
});

test('pendingQuests remove concluídas e bloqueadas', () => {
  const p = profile();
  const [q1, q2, q3] = [catalog.quests[0], catalog.quests[1], catalog.quests[2]];
  p.progress[q1.id] = { done: true, objectives: {} };
  p.progress[q2.id] = { blocked: true, objectives: {} };
  const pending = M.pendingQuests([q1, q2, q3], p);
  assert.deepEqual(pending.map(q => q.id), [q3.id]);
  assert.deepEqual(M.pendingQuests([q1, q2, q3], p, true).map(q => q.id), [q2.id, q3.id]);
});

test('materials ignora itens de quests concluídas e objetivos concluídos', () => {
  const p = profile();
  const q = catalog.quests.find(x => (x.steps || []).some(s => (s.objectives || []).some(o => (o.need?.items || []).length)));
  assert.ok(q, 'precisa existir quest com item em objetivo');
  const real = catalog.quests.find(x => (x.steps || []).some(s => (s.objectives || []).some(o => (o.need?.items || []).length)));
  assert.ok(real, 'precisa existir quest com item em objetivo');
  assert.ok(M.required(real, p).length > 0, 'quest pendente pede itens');
  p.progress[real.id] = { done: true, objectives: {} };
  assert.equal(M.required(real, p).length, 0, 'quest concluída não pede mais itens');
  delete p.progress[real.id];
  const synthetic = {
    id: 900001, level: 1, need: { items: [1], quantities: [2], quests: [], achievements: [] },
    steps: [{ id: 1, objectives: [
      { id: 11, text: 'Leve trigo', kind: 'QuestObjectiveBringItemToNpcData', params: { parameter1: 2, parameter2: 5 }, need: { items: [2], quantities: [5], itemToUse: [], dungeons: [] } },
      { id: 12, text: 'Leve cevada', kind: 'QuestObjectiveBringItemToNpcData', params: { parameter1: 3, parameter2: 7 }, need: { items: [3], quantities: [7], itemToUse: [], dungeons: [] } },
    ] }],
  };
  const before2 = M.required(synthetic, p);
  assert.ok(before2.some(x => x.id === 2 && x.qty === 5) && before2.some(x => x.id === 3 && x.qty === 7), 'itens dos dois objetivos na lista');
  p.progress[synthetic.id] = { objectives: { 11: true }, active: true };
  const after2 = M.required(synthetic, p);
  assert.ok(!after2.some(x => x.id === 2), 'item do objetivo concluído sai da lista');
  assert.ok(after2.some(x => x.id === 3 && x.qty === 7), 'item do objetivo pendente permanece');
  p.progress[synthetic.id] = { done: true, objectives: {} };
  assert.equal(M.required(synthetic, p).length, 0, 'concluir a quest também remove o pré-requisito de itens');
  delete p.progress[synthetic.id];
});

test('dados locais de almanax e souls foram gerados', () => {
  const almanax = require('../data/almanax.json');
  const souls = require('../data/souls.json');
  assert.equal(Object.keys(almanax.days).length, 365);
  assert.ok(almanax.days['12-19'].items.length >= 1);
  assert.ok(souls.counts.arch > 250 && souls.counts.boss > 40 && souls.counts.ochre >= 337);
  const ids = new Set(souls.monsters.map(m => m.id));
  assert.equal(ids.size, souls.monsters.length, 'monstros sem duplicatas');
});
