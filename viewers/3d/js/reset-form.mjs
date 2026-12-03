// Native reset's default action may run after queued microtasks. Reset values
// explicitly so rendering and the host's state sync see the same values now.
export function resetToPreset(event, form, preset, apply) {
  event.preventDefault();
  for (const field of form.querySelectorAll('input, select')) {
    if (!Object.hasOwn(preset, field.id)) continue;
    if (field.type === 'checkbox') field.checked = preset[field.id];
    else field.value = preset[field.id];
  }
  apply();
}
