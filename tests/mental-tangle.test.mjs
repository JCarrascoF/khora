import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const utilsSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'js', 'utils.js'), 'utf8');
const stateVaultSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'js', 'state-vault.js'), 'utf8');
const stateSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'js', 'state.js'), 'utf8');
const mentalTangleSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'js', 'subapp-mental-tangle.js'), 'utf8');
const i18nDictSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'js', 'i18n-dict.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'js', 'app.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(ROOT_DIR, 'public', 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(ROOT_DIR, 'public', 'sw.js'), 'utf8');

function createStubElement(id = '') {
  const attrs = {};
  const classes = new Set();
  return {
    id,
    attrs,
    hidden: false,
    textContent: '',
    innerHTML: '',
    value: '',
    style: {},
    dataset: {},
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      contains: (name) => classes.has(name)
    },
    setAttribute(k, v) {
      attrs[k] = String(v);
    },
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
    },
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => []
  };
}

function loadHarness() {
  const store = new Map();
  const elements = new Map([['mental-tangle-view', createStubElement('mental-tangle-view')]]);
  const ensureEl = (id) => {
    if (!elements.has(id)) elements.set(id, createStubElement(id));
    return elements.get(id);
  };

  const navigated = [];
  const toasts = [];

  const context = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON,
    Array,
    Object,
    Set,
    Map,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear()
    },
    document: {
      getElementById: (id) => ensureEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => createStubElement(),
      documentElement: { getAttribute: () => null, setAttribute: () => {} },
      body: { dataset: {}, classList: { add() {}, remove() {} } },
      addEventListener() {}
    },
    window: {
      location: { hash: '' },
      scrollTo() {},
      addEventListener() {}
    },
    navigator: {}
  };
  context.globalThis = context;
  context.window.window = context.window;
  context.window.document = context.document;
  context.window.localStorage = context.localStorage;

  vm.runInNewContext(utilsSrc, context);
  vm.runInNewContext(stateVaultSrc, context);
  vm.runInNewContext(stateSrc, context);
  vm.runInNewContext(i18nDictSrc, context);
  vm.runInNewContext(mentalTangleSrc, context);

  context.window.app = {
    navigate: (view) => navigated.push(view),
    showToast: (msg) => toasts.push(msg)
  };
  context.window.brujulaValoresApp = {
    formData: { situation: '', selectedValue: '' },
    reset() {
      this.formData = { situation: '', selectedValue: '' };
    }
  };
  context.window.espacioActApp = {
    formData: { thought: '' },
    resetForm() {
      this.formData = { thought: '' };
    }
  };

  return {
    context,
    sm: context.window.stateManager,
    app: context.window.mentalTangleApp,
    container: ensureEl('mental-tangle-view'),
    navigated,
    toasts,
    dict: context.KHORA_I18N_DICT
  };
}

test('StateManager persists mentalTangles, enforces max 3 threads, and supports seed/clear/export/import', () => {
  const { sm } = loadHarness();
  assert.equal(sm.getMentalTangles().length, 0);

  const saved = sm.addMentalTangle({
    brainDump: 'Mucho ruido mental entre trabajo y familia',
    threads: ['Hilo 1', 'Hilo 2', 'Hilo 3', 'Hilo 4 (extra)'],
    status: 'resting'
  });

  assert.equal(saved.threads.length, 3);
  assert.equal(saved.status, 'resting');
  assert.equal(sm.getMentalTangles().length, 1);

  const exported = sm.exportData();
  const parsed = JSON.parse(exported);
  assert.equal(parsed.mentalTangles.length, 1);

  sm.clearAllData();
  assert.equal(sm.getMentalTangles().length, 0);

  assert.equal(sm.importData(exported), true);
  assert.equal(sm.getMentalTangles().length, 1);

  sm.seedDemoData();
  assert.ok(sm.getMentalTangles().some((t) => t.id === 'demo_tangle_1'));
  sm.clearExampleData();
  assert.equal(sm.getMentalTangles().some((t) => t.id === 'demo_tangle_1'), false);
  assert.equal(sm.getMentalTangles().length, 1);
});

test('MentalTangleApp renders 3-moment flow, collapses raw dump in Step 3, and reopens resting tangle directly at Step 3', () => {
  const { sm, app, container } = loadHarness();

  // Step 1: initial empty state
  app.onEnterView();
  assert.equal(app.currentStep, 1);
  assert.match(container.innerHTML, /tangle-brain-dump/);
  assert.match(container.innerHTML, /Extraer 1–3 hilos/);

  // Step 2: extraction with max 3 threads
  app.draftBrainDump = 'A me lleva a B y B me lleva a C';
  app.draftThreads = ['Hilo A', 'Hilo B'];
  app.setStep(2);
  assert.equal(app.currentStep, 2);
  assert.match(container.innerHTML, /tangle-raw-ref/);
  assert.match(container.innerHTML, /Mirar con aire/);

  // Save and move to Step 3
  const saved = sm.addMentalTangle({
    brainDump: app.draftBrainDump,
    threads: app.draftThreads,
    status: 'resting'
  });
  app.activeTangleId = saved.id;
  app.setStep(3);

  assert.equal(app.currentStep, 3);
  assert.match(container.innerHTML, /Hilo A/);
  assert.match(container.innerHTML, /Hilo B/);
  // Raw dump must be inside collapsed <details class="tangle-raw-disclosure"> without open attribute
  assert.match(container.innerHTML, /<details class="tangle-raw-disclosure">/);
  assert.doesNotMatch(container.innerHTML, /<details class="tangle-raw-disclosure" open/);

  // Re-entering view while tangle is resting opens directly at Step 3
  app.currentStep = 1;
  app.activeTangleId = null;
  app.onEnterView();
  assert.equal(app.currentStep, 3);
  assert.equal(app.activeTangleId, saved.id);
});

test('MentalTangleApp supports guilt-free pause, value connection, release, and derivation to Compass, ACT Space, and Therapy', () => {
  const { sm, app, navigated, context } = loadHarness();
  const saved = sm.addMentalTangle({
    brainDump: 'Todo junto',
    threads: ['Decidir sobre el proyecto', 'Ansiedad por la llamada', 'Tema para terapia'],
    status: 'resting'
  });
  app.activeTangleId = saved.id;
  app.setStep(3);

  const [t1, t2, t3] = sm.getMentalTangles()[0].threads;

  // Pause t1
  app.handleThreadAction('pause', t1.id);
  assert.equal(sm.getMentalTangles()[0].threads[0].status, 'paused');

  // Connect value to t1
  app.updateThread(t1.id, { valueRef: 'Autocuidado' });
  assert.equal(sm.getMentalTangles()[0].threads[0].valueRef, 'Autocuidado');

  // Derive t1 to Compass
  app.deriveThread(t1.id, 'compass');
  assert.equal(sm.getMentalTangles()[0].threads[0].status, 'derived');
  assert.equal(sm.getMentalTangles()[0].threads[0].derivedTo, 'compass');
  assert.equal(context.window.brujulaValoresApp.formData.situation, 'Decidir sobre el proyecto');
  assert.equal(navigated.at(-1), 'compass');

  // Derive t2 to ACT Space
  app.deriveThread(t2.id, 'act-space');
  assert.equal(sm.getMentalTangles()[0].threads[1].derivedTo, 'act-space');
  assert.equal(context.window.espacioActApp.formData.thought, 'Ansiedad por la llamada');
  assert.equal(navigated.at(-1), 'act-space');

  // Derive t3 to Therapy Notebook
  const beforeNotes = sm.getTherapyReflections().length;
  app.deriveThread(t3.id, 'therapy');
  assert.equal(sm.getMentalTangles()[0].threads[2].derivedTo, 'therapy');
  assert.equal(sm.getTherapyReflections().length, beforeNotes + 1);
  assert.equal(sm.getTherapyReflections()[0].text, 'Tema para terapia');
  assert.equal(navigated.at(-1), 'therapy');
});

test('Mental tangle is wired in index.html, sw.js, app.js, and EN i18n dictionary', () => {
  const { dict } = loadHarness();
  assert.match(indexHtml, /id="mental-tangle-view"/);
  assert.match(indexHtml, /subapp-mental-tangle\.js/);
  assert.match(swSrc, /subapp-mental-tangle\.js/);
  assert.match(appSrc, /'mental-tangle'/);
  assert.match(appSrc, /Despejar la Maraña/);
  assert.match(appSrc, /Se me mezclan varios frentes/);

  const requiredKeys = [
    'Despejar la Maraña',
    'Se me mezclan varios frentes',
    '1. Descargar',
    '2. Extraer',
    '3. Releer',
    'Pausa consciente',
    'Conectar valor',
    'Derivar a…',
    'Ya no pesa',
    'Dejar reposar',
    'Nuevo vaciado',
    'Ver vaciado original (plegado)'
  ];
  for (const key of requiredKeys) {
    assert.ok(dict.EXACT_MAP[key], `Missing EN translation for "${key}"`);
  }
});
