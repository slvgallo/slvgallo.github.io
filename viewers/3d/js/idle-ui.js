// Keep the model unobstructed after three seconds without input.
const IDLE_DELAY_MS = 3000;
const WHEEL_SETTLE_MS = 250;
export function setupIdleUI(container) {
  const surfaces = [...container.querySelectorAll('.viewer-toolbar, .settings')];
  const pointers = new Set();
  let timer, wheelTimer;
  const modelPointers = new Set();
  const movementKeys = new Set();
  let wheeling = false;
  const actions = container.querySelector('.toolbar-actions');
  function syncInteraction() {
    const active = modelPointers.size > 0 || movementKeys.size > 0 || wheeling;
    container.classList.toggle('ui-operating', active);
    if (actions) actions.inert = active;
  }
  const canvas = container.querySelector('canvas');
  canvas?.addEventListener('pointerdown', e => {
    modelPointers.add(e.pointerId);
    syncInteraction();
  });
  canvas?.addEventListener('wheel', () => {
    wheeling = true;
    clearTimeout(wheelTimer);
    syncInteraction();
    wheelTimer = setTimeout(() => { wheeling = false; syncInteraction(); wake(); }, WHEEL_SETTLE_MS);
  }, { passive: true });
  const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  document.addEventListener('keydown', e => {
    if (document.activeElement === canvas && movement.has(e.code)) {
      movementKeys.add(e.code);
      syncInteraction();
    }
  });
  document.addEventListener('keyup', e => {
    if (movementKeys.delete(e.code)) { syncInteraction(); wake(); }
  });
  function hide() {
    const focused = document.activeElement;
    const keyboardFocus = surfaces.some(surface => surface.contains(focused)) && focused?.matches(':focus-visible');
    if (pointers.size || keyboardFocus || container.querySelector('.settings:not([hidden])')) {
      timer = setTimeout(hide, IDLE_DELAY_MS);
      return;
    }
    container.classList.add('ui-idle');
    for (const surface of surfaces) surface.inert = true;
  }
  function wake() {
    clearTimeout(timer);
    container.classList.remove('ui-idle');
    for (const surface of surfaces) surface.inert = false;
    timer = setTimeout(hide, IDLE_DELAY_MS);
  }
  for (const event of ['pointermove', 'pointerdown', 'wheel', 'input', 'change', 'focusin']) {
    container.addEventListener(event, wake, { capture: true, passive: true });
  }
  container.addEventListener('pointerdown', e => pointers.add(e.pointerId));
  for (const event of ['pointerup', 'pointercancel']) {
    window.addEventListener(event, e => {
      modelPointers.delete(e.pointerId);
      syncInteraction();
      if (pointers.delete(e.pointerId)) wake();
    });
  }
  document.addEventListener('keydown', e => {
    if (container.contains(document.activeElement) || e.key === 'Tab') wake();
  }, true);
  window.addEventListener('blur', () => {
    pointers.clear(); modelPointers.clear(); movementKeys.clear();
    clearTimeout(wheelTimer); wheeling = false; syncInteraction();
  });
  wake();
}
