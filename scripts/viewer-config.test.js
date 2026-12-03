const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('work configuration merges defaults and isolates reset values per work', async () => {
  const { resolveConfig } = await import('../viewers/3d/js/config.mjs');
  const fat = resolveConfig(JSON.parse(fs.readFileSync('works/1407-4/viewer.json')));
  assert.equal(fat.look, 'studio');
  assert.equal(fat.presets.studio.background, '#fff3df');
  assert.equal(fat.presets.saved.background, '#ebebeb');
  const other = resolveConfig({ version:1, look:'studio', presets:{ studio:{ 'key-intensity':1.2 } } });
  assert.equal(other.presets.studio['key-intensity'], '1.2');
  assert.equal(fat.presets.studio['key-intensity'], '0.7');
  assert.equal(other.presets.studio['auto-rotate'], true);
  assert.throws(() => resolveConfig({ version:2 }));
  for (const value of [null, true, '', ' ']) {
    assert.throws(() => resolveConfig({ settings:{ 'key-intensity':value } }));
  }
  assert.throws(() => resolveConfig({ settings:{ background:'red' } }));
  assert.throws(() => resolveConfig({ settings:{ 'ambient-intensity':NaN } }));
  assert.throws(() => resolveConfig({ camera:{ position:[0,1] } }));
});
