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
