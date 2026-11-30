import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function createElementStub(id = '') {
  const listeners = new Map();
  let html = '';
  return {
    id,
    value: '',
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() { return false; }
    },
    dataset: {},
    setAttribute() {},
    getAttribute() { return null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    get innerHTML() { return html; },
    set innerHTML(val) { html = String(val || ''); }
  };
}

function loadCalendarHarness({ initialLang = 'es' } = {}) {
  const homeView = createElementStub('home-view');
  const insightView = createElementStub('insight-view');
  const modal = createElementStub('app-modal');
  const modalBody = createElementStub('modal-body');
  const sections = new Map([
    ['home-view', homeView],
    ['guide-view', createElementStub('guide-view')],
    ['profile-view', createElementStub('profile-view')],
    ['false-peace-view', createElementStub('false-peace-view')],
    ['act-space-view', createElementStub('act-space-view')],
    ['patterns-view', createElementStub('patterns-view')],
    ['compass-view', createElementStub('compass-view')],
    ['pills-anchors-view', createElementStub('pills-anchors-view')],
    ['insight-view', insightView]
  ]);

  const store = { act_lang_pref: initialLang };
  const noop = () => {};

  const documentStub = {
    documentElement: {
      setAttribute() {},
      getAttribute() { return null; },
      style: { setProperty() {} }
    },
    body: { classList: { add() {}, remove() {}, contains() { return false; } } },
    getElementById(id) {
      if (sections.has(id)) return sections.get(id);
      if (id === 'app-modal') return modal;
      if (id === 'modal-body') return modalBody;
      return createElementStub(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    createElement: (tag) => createElementStub(tag)
  };

  const windowStub = {
    location: { hash: '' },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: noop,
    scrollTo: noop,
    fetch: async () => ({ ok: false, json: async () => ({}) }),
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; }
    },
    document: documentStub
  };
  windowStub.window = windowStub;

  const context = vm.createContext({
    window: windowStub,
    document: documentStub,
    localStorage: windowStub.localStorage,
    fetch: windowStub.fetch,
    navigator: { userAgent: 'node-test' },
    console,
    setTimeout,
    clearTimeout,
    URL,
    Blob
  });

  const scripts = [
    'public/js/utils.js',
    'public/js/i18n-dict.js',
    'public/js/i18n.js',
    'public/js/state-vault.js',
    'public/js/state.js',
    'public/js/subapp-insight.js',
    'public/js/app.js'
  ];

  for (const rel of scripts) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, context, { filename: rel });
  }

  const stateManager = context.window.stateManager;
  const InsightAppCtor = vm.runInContext('InsightApp', context);
  const AppControllerCtor = vm.runInContext('AppController', context);
  const insightApp = new InsightAppCtor();
  context.window.insightApp = insightApp;
  const app = new AppControllerCtor();
  context.window.app = app;
  app.renderContextSubnav = noop;

  return { context, stateManager, insightApp, app, homeView, insightView, modalBody };
}

test('stateManager saves, updates, deletes, exports, and clears example emotional check-ins', () => {
  const { stateManager } = loadCalendarHarness();

  stateManager.clearAllData();
  assert.equal(stateManager.getEmotionalCheckins().length, 0);

  const first = stateManager.saveEmotionalCheckin({
    date: '2026-11-23',
    timestamp: 1795430000000,
    tone: 2,
    tags: ['Revoltijo', 'Saturación'],
    actStance: 'making_room',
    note: 'Mañana revuelta'
  });
  const second = stateManager.saveEmotionalCheckin({
    date: '2026-11-23',
    timestamp: 1795450000000,
    tone: 4,
    tags: ['Alivio'],
    actStance: 'values_step',
    note: 'Tarde más tranquila'
  });

  const list = stateManager.getEmotionalCheckins();
  assert.equal(list.length, 2);
  assert.equal(list[0].id, second.id);
  assert.deepEqual([...list[1].tags], ['Revoltijo', 'Saturación']);

  const updated = stateManager.saveEmotionalCheckin({
    id: first.id,
    date: '2026-11-23',
    tone: 3,
    tags: ['Revoltijo'],
    actStance: 'values_step',
    note: 'Actualizado'
  });
  assert.equal(updated.tone, 3);
  assert.equal(updated.note, 'Actualizado');

  const exported = stateManager.exportData();
  stateManager.clearAllData();
  assert.equal(stateManager.getEmotionalCheckins().length, 0);
  assert.equal(stateManager.importData(exported), true);
  assert.equal(stateManager.getEmotionalCheckins().length, 2);

  stateManager.seedDemoData();
  assert.ok(stateManager.getEmotionalCheckins().length > 2);
  stateManager.clearExampleData();
  assert.equal(stateManager.getEmotionalCheckins().length, 2);

  stateManager.deleteEmotionalCheckin(first.id);
  assert.equal(stateManager.getEmotionalCheckins().length, 1);
});

test('AppController routes calendar/calendario to InsightApp calendario tab and renders monthly grid', () => {
  const { app, insightApp, insightView, homeView, stateManager } = loadCalendarHarness();

  stateManager.clearAllData();
  stateManager.saveEmotionalCheckin({
    date: stateManager.formatLocalDateKey(),
    tone: 2,
    tags: ['Revoltijo', 'Niebla mental'],
    actStance: 'making_room',
    note: 'Revoltijo hoy'
  });

  app.renderGuiaInicio();
  assert.match(homeView.innerHTML, /Quiero apuntar cómo me siento/);
  assert.doesNotMatch(homeView.innerHTML, /Cargado/);

  app.navigate('calendar');
  assert.equal(insightApp.activeInsightTab, 'calendario');
  assert.match(insightView.innerHTML, /cal-grid/);
  assert.match(insightView.innerHTML, /Revoltijo/);

  app.navigate('calendario');
  assert.equal(insightApp.activeInsightTab, 'calendario');

  // Ensure #calendar is registered in validViews in AppController.init so hashchange never redirects to home
  const appSource = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  assert.match(appSource, /this\.validViews\s*=\s*\[[\s\S]*?'calendar'/);

  // Ensure touch-sticky :hover on climate flow cards stays guarded by @media (hover: hover)
  const surfacesSource = fs.readFileSync(path.join(ROOT, 'public/css/surfaces.css'), 'utf8');
  assert.match(surfacesSource, /@media \(hover: hover\)\s*\{\s*\.climate-tone-flow-card:hover/);

  // Month/year picker renders when toggled
  insightApp.showCalendarMonthPicker = true;
  insightApp.calendarPickerYear = 2025;
  insightApp.render();
  assert.match(insightView.innerHTML, /cal-month-picker/);
  assert.match(insightView.innerHTML, /2025/);
  assert.match(insightView.innerHTML, /data-cal-pick-month="0"/);
});

test('openEmotionalCheckinFlow uses Typeform shell without date picker and exposes life areas in KhoraClimate', () => {
  const { context, app, homeView } = loadCalendarHarness();
  const climate = context.window.KhoraClimate;
  assert.ok(Array.isArray(climate.AREAS) && climate.AREAS.length > 0);
  assert.equal(climate.getTagLabel('Trabajo', true), 'Work');

  homeView.classList.contains = (cls) => cls === 'active';
  let immersiveActive = false;
  app.setFlowImmersive = (active) => { immersiveActive = Boolean(active); };

  app.openEmotionalCheckinFlow();
  assert.equal(immersiveActive, true);
  assert.match(homeView.innerHTML, /act-typeform-shell/);
  assert.match(homeView.innerHTML, /climate-tones-flow-list/);
  assert.doesNotMatch(homeView.innerHTML, /type="date"/);
});
