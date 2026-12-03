const { test } = require('node:test');
const assert = require('node:assert/strict');
test('reset applies the selected preset synchronously before state publication', async () => {
  const { resetToPreset } = await import('../viewers/3d/js/reset-form.mjs');
  const { savedLook, studioLook } = await import('../viewers/3d/js/render-presets.mjs');
  for (const preset of [savedLook, studioLook]) {
    const fields = [
      { id: 'ambient-intensity', type: 'range', value: '5' },
      { id: 'light-anchor', type: 'select-one', value: 'camera' },
      { id: 'override-color', type: 'checkbox', checked: !preset['override-color'] },
    ];
    const event = new Event('reset', { cancelable: true });
    let applied = false;
    resetToPreset(event, { querySelectorAll: () => fields }, preset, () => {
      assert.equal(event.defaultPrevented, true);
      assert.equal(fields[0].value, preset['ambient-intensity']);
      assert.equal(fields[1].value, preset['light-anchor']);
      assert.equal(fields[2].checked, preset['override-color']);
      applied = true;
    });
    assert.equal(applied, true);
  }
});
