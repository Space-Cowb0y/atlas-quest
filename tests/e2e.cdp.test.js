'use strict';
/**
 * End-to-end smoke test driving the real packaged runtime (Atlas Quest.exe,
 * Electron 39) over the Chrome DevTools Protocol with Node's built-in WebSocket.
 * Usage: node tests/e2e.cdp.test.js
 * Requires: ../../atlas-quest-test (portable runtime copy) and the freshly
 * packed resources/app.asar in it.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

const RUNTIME = path.resolve(__dirname, '..', '..', 'atlas-quest-test');
const EXE = path.join(RUNTIME, 'Atlas Quest.exe');
const OUT = path.resolve(__dirname, 'output');
const PORT = 9223;

fs.mkdirSync(OUT, { recursive: true });

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function connectCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find(t => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('CDP endpoint did not come up');
}

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && this.pending.has(m.id)) { const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); } }); }
  static async open(wsUrl) { const ws = new WebSocket(wsUrl); await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); }); return new Cdp(ws); }
  send(method, params = {}) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async eval(expression) { const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('page threw: ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; }
  async shot(name) { const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64')); }
}

test('atlas quest v1.2 smoke', { timeout: 180000, concurrency: false }, async t => {
  assert.ok(fs.existsSync(EXE), 'runtime executable must exist');
  const userDir = path.join(OUT, 'user-data');
  fs.rmSync(userDir, { recursive: true, force: true });
  const proc = spawn(EXE, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${userDir}`], { stdio: 'ignore' });
  try {
    const page = await connectCdp();
    const cdp = await Cdp.open(page.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    await t.test('carrega app, catálogo e abas novas', async () => {
      for (let i = 0; i < 60; i++) {
        const ready = await cdp.eval("!!(window.AtlasModel&&window.ATLAS_CATALOG&&window.ATLAS_ALMANAX&&window.ATLAS_SOULS&&document.querySelector('[data-tab=\"souls\"]'))");
        if (ready) break;
        await sleep(500);
      }
      assert.equal(await cdp.eval("window.ATLAS_CATALOG.quests.length"), 1998);
      assert.equal(await cdp.eval("Object.keys(window.ATLAS_ALMANAX.days).length"), 365);
      assert.equal(await cdp.eval("window.ATLAS_SOULS.monsters.length"), 343);
      const tabs = await cdp.eval("[...document.querySelectorAll('#nav [data-tab]')].map(b=>b.dataset.tab).join(',')");
      assert.ok(tabs.includes('souls') && tabs.includes('almanax') && tabs.includes('hunt'), 'novas abas presentes');
      await cdp.shot('01-dashboard.png');
    });

    await t.test('guia do Dofus Prateado com ações rápidas e materiais de pendentes', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"guides\"]').click()");
      await sleep(300);
      const label = await cdp.eval("[...document.querySelectorAll('.guide-section-label')].map(x=>x.textContent).join('|')");
      assert.ok(label.includes('Alinhamentos'), 'seção de alinhamentos visível');
      const guideId = await cdp.eval("(window.atlasGuides||[]).find(g=>/Prateado/.test(g.name))?.id");
      assert.ok(guideId);
      await cdp.eval(`[...document.querySelectorAll('[data-guide]')].find(b=>b.dataset.guide===${JSON.stringify(guideId)}).click()`);
      await sleep(400);
      // marca 3 primeiras quests como concluídas pelas ações rápidas
      for (let i = 0; i < 3; i++) { await cdp.eval(`document.querySelector('.quest-node .qa-done:not(.on)')?.click()`); await sleep(200); }
      await sleep(300);
      const doneCount = await cdp.eval("document.querySelectorAll('.quest-node .status-dot.done').length");
      assert.equal(doneCount, 3, 'três quests marcadas na própria lista');
      await cdp.shot('02-guide-quick-actions.png');
      const matsText = await cdp.eval("document.querySelector('#detail').innerText");
      assert.ok(/Itens para a sequência pendente/.test(matsText), 'lista de materiais de pendentes');
      const prog = await cdp.eval("JSON.parse(localStorage.getItem('atlas-progress-v1')).profiles[0]");
      const done = Object.values(prog.progress).filter(s => s.done).length;
      assert.equal(done, 3, 'progresso persistido');
    });

    await t.test('lista de quests com ações rápidas', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"quests\"]').click()");
      await sleep(300);
      const qa = await cdp.eval("document.querySelectorAll('.quest-list-row .qa').length");
      assert.ok(qa >= 20, 'ações rápidas nas linhas da lista');
      await cdp.eval("document.querySelector('.quest-list-row .qa-blocked').click()");
      await sleep(250);
      assert.equal(await cdp.eval("document.querySelectorAll('.quest-list-row .qa-blocked.on').length"), 1);
    });

    await t.test('sequência de alinhamento de Bonta', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"guides\"]').click()");
      await sleep(300);
      await cdp.eval(`[...document.querySelectorAll('[data-guide]')].find(b=>b.dataset.guide==='align-9-main').click()`);
      await sleep(300);
      const info = await cdp.eval("(()=>{const t=document.querySelector('#detail').innerText;return {count:window.atlasGuides.find(g=>g.id==='align-9-main').qs.length,hasTarche:t.includes('Treinamento com Tarche'),text:t.slice(0,120)}})()");
      assert.equal(info.count, 100, '100 quests na linha principal de Bonta');
      assert.ok(info.hasTarche);
      await cdp.shot('03-alignment-bonta.png');
    });

    await t.test('qol: configurações de overlay, bandeja e última aba', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"settings\"]').click()");
      await sleep(300);
      const text = await cdp.eval("document.querySelector('#detail').innerText");
      assert.ok(/Clique através/.test(text), 'opção de clique através visível');
      assert.ok(/bandeja/i.test(text), 'opção fechar para a bandeja visível');
      await cdp.eval("[...document.querySelectorAll('[data-act]')].find(b=>b.dataset.act==='clickthrough').click()");
      await sleep(250);
      assert.match(await cdp.eval("[...document.querySelectorAll('[data-act]')].find(b=>b.dataset.act==='clickthrough').textContent"), /Ativado/);
      assert.ok(await cdp.eval("!!document.getElementById('passthroughHint')"), 'aviso de clique através exibido');
      await cdp.eval("[...document.querySelectorAll('[data-act]')].find(b=>b.dataset.act==='clickthrough').click()");
      await sleep(200);
      await cdp.eval("document.querySelector('[data-tab=\"souls\"]').click()");
      await sleep(250);
      assert.equal(await cdp.eval("JSON.parse(localStorage.getItem('atlas-progress-v1')).lastTab"), 'souls', 'última aba persistida');
    });

    await t.test('tracker de almas', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"souls\"]').click()");
      await sleep(400);
      const archRows = await cdp.eval("document.querySelectorAll('.soul-row').length");
      assert.ok(archRows > 100, 'lista de arquimonstruos');
      await cdp.eval("document.querySelector('.soul-row .qa-soul').click()");
      await sleep(250);
      const cap = await cdp.eval("Object.values(JSON.parse(localStorage.getItem('atlas-progress-v1')).profiles[0].souls).filter(s=>s.c).length");
      assert.equal(cap, 1);
      const summary = await cdp.eval("document.querySelector('#detail').innerText");
      assert.ok(/Arquimonstruos/.test(summary) && /Colheita eterna/.test(summary));
      await cdp.shot('04-souls.png');
    });

    await t.test('planejador do almanax', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"almanax\"]').click()");
      await sleep(400);
      const cards = await cdp.eval("document.querySelectorAll('.alm-card').length");
      assert.equal(cards, 7, 'sete dias exibidos');
      const text = await cdp.eval("document.querySelector('#detail').innerText");
      assert.ok(/Compras da semana/.test(text));
      await cdp.eval("document.querySelector('[data-almdone]').click()");
      await sleep(200);
      const delivered = await cdp.eval("Object.keys(JSON.parse(localStorage.getItem('atlas-progress-v1')).profiles[0].almanax).length");
      assert.equal(delivered, 1, 'dia marcado como entregue');
      await cdp.shot('05-almanax.png');
    });

    await t.test('caça ao tesouro resolve pistas online', async () => {
      await cdp.eval("document.querySelector('[data-tab=\"hunt\"]').click()");
      await sleep(300);
      await cdp.eval("const h=document.querySelector('[data-hunt=\"x\"]');h.value=-1;h.dispatchEvent(new Event('change',{bubbles:true}));const h2=document.querySelector('[data-hunt=\"y\"]');h2.value=-1;h2.dispatchEvent(new Event('change',{bubbles:true}));");
      await sleep(200);
      await cdp.eval("document.querySelector('[data-hdir=\"0\"]').click()");
      for (let i = 0; i < 60; i++) { const n = await cdp.eval('document.querySelectorAll("#huntPick option").length'); if (n > 1) break; await sleep(500); }
      const candidates = await cdp.eval('document.querySelectorAll("#huntPick option").length - 1');
      assert.ok(candidates > 0, 'índices encontrados pelo DofusDB no menu dropdown');
      await cdp.eval('const s=document.querySelector("#huntPick");const o=[...s.options].find(o=>o.value&&o.value!=="-1");s.value=o.value;s.dispatchEvent(new Event("change",{bubbles:true}))');
      await sleep(600);
      const clue = await cdp.eval("JSON.parse(localStorage.getItem('atlas-progress-v1')).profiles[0].hunt.clue");
      assert.ok(clue && clue.name && Number.isFinite(clue.x), 'pista selecionada e persistida');
      const pos = await cdp.eval("(()=>{const hh=JSON.parse(localStorage.getItem('atlas-progress-v1')).profiles[0].hunt;return [hh.x,hh.y]})()");
      assert.ok(pos[0] === clue.x && pos[1] === clue.y, 'posição atualizada automaticamente para a pista');
      const toastText = await cdp.eval("document.getElementById('toast').textContent");
      assert.ok(toastText.includes('/travel ' + clue.x + ',' + clue.y), '/travel da pista copiado automaticamente: ' + toastText);
      await cdp.shot('06-hunt.png');
    });
  } finally {
    proc.kill('SIGKILL');
    await sleep(300);
  }
});
