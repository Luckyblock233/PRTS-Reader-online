import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('startup deletes retired notes for every snapshot while preserving progress and settings', () => {
  const first = 'a'.repeat(64);
  const second = '12'.repeat(32);
  const prefs = 'terra-reading-preferences-v1';
  const settings = { theme: 'light', font: 'huiwen', density: 'compact' };
  const retained = new Map([
    [`terra-source-notes-${first}-last`, 'chapter'],
    [`terra-reading-position-${second}`, '{"chapterId":"another","index":6}'],
    ['terra-reader-panels-v1', '{"railCollapsed":true}'],
    [`terra-source-notes-${first}-unrelated`, 'keep'],
    ['other-app', 'keep'],
    [prefs, JSON.stringify(settings)],
  ]);
  const stored = new Map([
    [`terra-source-notes-${first}`, '[{"note":"sample","bookmark":true}]'],
    [`terra-source-notes-${second}`, 'malformed'],
    ...retained,
  ]);
  stored.set(prefs, JSON.stringify({ ...settings, notes: 'pinned' }));
  const removed = [];
  const localStorage = {
    get length() {
      return stored.size;
    },
    key: (index) => [...stored.keys()][index],
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem(key) {
      removed.push(key);
      stored.delete(key);
    },
  };
  const script = readFileSync('public/preferences.js', 'utf8');
  for (let visit = 0; visit < 2; visit++) {
    const dataset = {};
    vm.runInNewContext(script, {
      document: { documentElement: { dataset }, addEventListener() {} },
      localStorage,
    });
    assert.deepEqual(stored, retained);
    assert.equal(removed.length, 2);
    assert.equal(dataset.theme, 'light');
  }
});

test('unavailable browser storage does not prevent the site from loading', () => {
  const dataset = {};
  vm.runInNewContext(readFileSync('public/preferences.js', 'utf8'), {
    document: { documentElement: { dataset }, addEventListener() {} },
    get localStorage() {
      throw new Error('access denied');
    },
  });
  assert.equal(dataset.theme, 'dark');
  assert.equal(dataset.font, 'noto');
});

test('the first paint restores supported reading fonts and falls back to Noto for retired ones', () => {
  const script = readFileSync('public/preferences.js', 'utf8');
  for (const [font, expected] of [
    [undefined, 'noto'],
    ['glow', 'noto'],
    ['noto', 'noto'],
    ['wenkai', 'noto'],
    ['serif', 'noto'],
    ['smiley', 'smiley'],
    ['huiwen', 'huiwen'],
    ['xiangcui', 'xiangcui'],
    ['sans', 'sans'],
  ]) {
    const dataset = {};
    vm.runInNewContext(script, {
      document: { documentElement: { dataset }, addEventListener() {} },
      localStorage: { getItem: () => (font ? JSON.stringify({ font }) : null) },
    });
    assert.equal(dataset.font, expected);
  }
});

for (const [name, controls, trigger] of [
  ['header', ['themeToggle'], 'themeToggle'],
  ['search header', ['themeToggle', 'readerThemeToggle'], 'themeToggle'],
  ['reader sidebar', ['themeToggle', 'readerThemeToggle'], 'readerThemeToggle'],
]) {
  test(`${name} updates the theme and retains reading preferences`, () => {
    const handlers = {};
    const attributes = {};
    const buttons = Object.fromEntries(
      controls.map((id) => [
        id,
        {
          textContent: id === 'readerThemeToggle' ? '切换主题' : 'SVG icon',
          setAttribute(name, value) {
            attributes[id] = { [name]: value };
          },
          addEventListener(event, handler) {
            assert.equal(event, 'click');
            handlers[id] = handler;
          },
        },
      ]),
    );
    const dataset = {};
    let saved = JSON.stringify({ theme: 'light', font: 'huiwen', focus: 'on' });
    const context = {
      document: {
        documentElement: { dataset },
        getElementById: (id) => buttons[id] ?? null,
        addEventListener: (_, ready) => ready(),
      },
      localStorage: {
        getItem: () => saved,
        setItem: (_, value) => {
          saved = value;
        },
      },
      window: { dispatchEvent() {}, addEventListener() {} },
      Event: class {},
    };
    vm.runInNewContext(readFileSync('public/preferences.js', 'utf8'), context);
    assert.equal(dataset.focus, undefined);
    for (const id of controls) {
      assert.equal(buttons[id].textContent, id === 'readerThemeToggle' ? '切换主题' : 'SVG icon');
      assert.equal(attributes[id]['aria-label'], '切换到夜间模式');
    }
    handlers[trigger]();
    assert.equal(dataset.theme, 'dark');
    for (const id of controls) {
      assert.equal(buttons[id].textContent, id === 'readerThemeToggle' ? '切换主题' : 'SVG icon');
      assert.equal(attributes[id]['aria-label'], '切换到白天模式');
    }
    assert.equal(JSON.parse(saved).font, 'huiwen');
    assert.equal(JSON.parse(saved).focus, undefined);
  });
}

test('the compact reading switch keeps its label while restoring and changing state', () => {
  const controls = Object.fromEntries(
    ['readingFont', 'lineSpacing', 'compactToggle', 'size'].map((id) => [
      id,
      {
        textContent: '紧凑模式',
        attributes: {},
        handlers: {},
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        addEventListener(event, handler) {
          this.handlers[event] = handler;
        },
      },
    ]),
  );
  const dataset = {};
  let saved = JSON.stringify({ density: 'compact', font: 'sans' });
  vm.runInNewContext(readFileSync('public/preferences.js', 'utf8'), {
    document: {
      documentElement: { dataset },
      getElementById: (id) => controls[id] ?? null,
      addEventListener: (_, ready) => ready(),
    },
    localStorage: {
      getItem: () => saved,
      setItem: (_, value) => {
        saved = value;
      },
    },
    window: { dispatchEvent() {}, addEventListener() {} },
    Event: class {},
  });
  const compact = controls.compactToggle;
  assert.equal(compact.attributes['aria-checked'], 'true');
  compact.handlers.click();
  assert.equal(compact.attributes['aria-checked'], 'false');
  assert.equal(compact.textContent, '紧凑模式');
  assert.equal(dataset.density, 'comfortable');
  assert.equal(JSON.parse(saved).font, 'sans');
});

test('the font-size dropdown restores and saves the selected size', () => {
  const script = readFileSync('public/preferences.js', 'utf8');
  let saved = JSON.stringify({ size: 'large' });

  function loadReader() {
    const dataset = {};
    const events = [];
    const handlers = {};
    const windowHandlers = {};
    const recordDialog = { open: false };
    const size = {
      dataset: {},
      addEventListener(type, listener) {
        handlers[type] = listener;
      },
    };
    const controls = { size, recordReader: recordDialog };
    vm.runInNewContext(script, {
      document: {
        documentElement: { dataset },
        getElementById: (id) => controls[id] ?? null,
        addEventListener: (_, ready) => ready(),
      },
      localStorage: {
        getItem: () => saved,
        setItem: (_, value) => {
          saved = value;
        },
      },
      window: {
        addEventListener(type, listener) {
          windowHandlers[type] = listener;
        },
        dispatchEvent(event) {
          events.push(event.type);
        },
      },
      Event: class {
        constructor(type) {
          this.type = type;
        }
      },
    });
    return {
      dataset,
      events,
      size,
      handlers,
      windowHandlers,
      recordDialog,
      select(value) {
        size.value = value;
        handlers.change({ target: size });
      },
    };
  }

  const reader = loadReader();
  assert.equal(reader.size.value, 'large');
  assert.equal(reader.dataset.textSize, 'large');
  assert.equal(reader.handlers.click, undefined);
  const pointer = { currentTarget: reader.size, button: 0 };
  reader.handlers.pointerdown(pointer);
  assert.equal(reader.size.dataset.pointerFocus, '');
  for (const value of ['standard', 'large', 'small']) {
    reader.select(value);
    assert.equal(reader.dataset.textSize, value);
    assert.equal(JSON.parse(saved).size, value);
    assert.deepEqual(reader.events.splice(0), ['reader:beforeappearance', 'reader:appearance']);
  }
  assert.equal(reader.size.dataset.pointerFocus, '');
  reader.handlers.keydown({ currentTarget: reader.size });
  assert.equal(reader.size.dataset.pointerFocus, undefined);
  reader.handlers.pointerdown(pointer);
  reader.handlers.blur({ currentTarget: reader.size });
  assert.equal(reader.size.dataset.pointerFocus, undefined);
  const restored = loadReader();
  assert.equal(restored.size.value, 'small');
  assert.equal(restored.dataset.textSize, 'small');
  restored.recordDialog.open = true;
  saved = JSON.stringify({ size: 'large' });
  restored.windowHandlers.storage({ key: 'terra-reading-preferences-v1' });
  assert.equal(restored.dataset.textSize, 'small');
  restored.recordDialog.open = false;
  restored.windowHandlers['reader:recordclosed']();
  assert.equal(restored.size.value, 'large');
  assert.equal(restored.dataset.textSize, 'large');
  assert.deepEqual(restored.events, ['reader:beforeappearance', 'reader:appearance']);
});
