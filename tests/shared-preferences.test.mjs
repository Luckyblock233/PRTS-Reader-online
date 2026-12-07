import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

for (const [name, controls] of [
  ['header icon', [['themeToggle', false]]],
  ['home text button', [['themeToggle', true]]],
  [
    'search header and reading settings',
    [
      ['themeToggle', false],
      ['readerThemeToggle', true],
    ],
  ],
]) {
  test(`${name} reflect the theme and retain reading preferences`, () => {
    const handlers = {};
    const attributes = {};
    const buttons = Object.fromEntries(
      controls.map(([id, showText]) => [
        id,
        {
          hasAttribute(name) {
            return name === 'data-theme-static'
              ? id === 'readerThemeToggle'
              : showText && name === 'data-theme-text';
          },
          textContent: id === 'readerThemeToggle' ? '切换主题' : '',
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
    let saved = JSON.stringify({ theme: 'light', font: 'wenkai', focus: 'on', notes: 'pinned' });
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
      window: { dispatchEvent() {} },
      Event: class {},
    };
    vm.runInNewContext(readFileSync('public/preferences.js', 'utf8'), context);
    assert.equal(dataset.focus, undefined);
    for (const [id, showText] of controls) {
      const themeText = id === 'readerThemeToggle' ? '切换主题' : showText ? '切换到夜间模式' : '☾';
      assert.equal(buttons[id].textContent, themeText);
    }
    handlers[controls.at(-1)[0]]();
    assert.equal(dataset.theme, 'dark');
    for (const [id, showText] of controls) {
      const themeText =
        id === 'readerThemeToggle' ? '切换主题' : showText ? '切换到白天模式' : '☀';
      assert.equal(buttons[id].textContent, themeText);
      assert.equal(attributes[id]['aria-label'], '切换到白天模式');
    }
    assert.equal(JSON.parse(saved).font, 'wenkai');
    assert.equal(JSON.parse(saved).focus, undefined);
    assert.equal(dataset.notes, undefined);
    assert.equal(JSON.parse(saved).notes, undefined);
  });
}

test('the font-size dropdown restores and saves the selected size', () => {
  const script = readFileSync('public/preferences.js', 'utf8');
  let saved = JSON.stringify({ size: 'large' });

  function loadReader() {
    const dataset = {};
    const events = [];
    const handlers = {};
    const size = {
      dataset: {},
      addEventListener(type, listener) {
        handlers[type] = listener;
      },
    };
    const controls = {
      readingFont: { addEventListener() {} },
      lineSpacing: { addEventListener() {} },
      compactToggle: { addEventListener() {}, setAttribute() {} },
      size,
    };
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
});
