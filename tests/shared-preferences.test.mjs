import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

for (const showText of [false, true]) {
  test(`theme ${showText ? 'text button' : 'header icon'} retains reading preferences`, () => {
    const handlers = {};
    const attributes = {};
    const button = {
      hasAttribute: (name) => showText && name === 'data-theme-text',
      setAttribute(name, value) {
        attributes[name] = value;
      },
      addEventListener(event, handler) {
        handlers[event] = handler;
      },
    };
    const dataset = {};
    let saved = JSON.stringify({ theme: 'light', font: 'wenkai', focus: 'on' });
    const context = {
      document: {
        documentElement: { dataset },
        getElementById: (id) => (id === 'themeToggle' ? button : null),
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
    assert.equal(button.textContent, showText ? '切换到夜间模式' : '☾');
    handlers.click();
    assert.equal(dataset.theme, 'dark');
    assert.equal(button.textContent, showText ? '切换到白天模式' : '☀');
    assert.equal(attributes['aria-label'], '切换到白天模式');
    assert.equal(JSON.parse(saved).font, 'wenkai');
    assert.equal(JSON.parse(saved).focus, 'on');
  });
}
