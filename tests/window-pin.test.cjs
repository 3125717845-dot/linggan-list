const assert = require('node:assert/strict');
const test = require('node:test');

let togglePin;
try { ({ togglePin } = require('../window-pin.cjs')); } catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

test('置顶按钮每次点击都切换窗口置顶状态并返回新状态', () => {
  assert.equal(typeof togglePin, 'function', '需要实现置顶状态切换');
  let pinned = true;
  const window = {
    isAlwaysOnTop: () => pinned,
    setAlwaysOnTop: next => { pinned = next; },
  };

  assert.equal(togglePin(window), false);
  assert.equal(pinned, false);
  assert.equal(togglePin(window), true);
  assert.equal(pinned, true);
});
