// Keep the model unobstructed after three seconds without input.
export function setupIdleUI(container) {
  const surfaces = [...container.querySelectorAll('.viewer-toolbar, .settings')];
  const pointers = new Set();
  let timer;
  function hide() {
    const focused = document.activeElement;
    const keyboardFocus = surfaces.some(surface => surface.contains(focused)) && focused?.matches(':focus-visible');
    if (pointers.size || keyboardFocus || container.querySelector('.settings:not([hidden])')) {
      timer = setTimeout(hide, 3000);
      return;
    }
    container.classList.add('ui-idle');
    for (const surface of surfaces) surface.inert = true;
  }
  function wake() {
    clearTimeout(timer);
    container.classList.remove('ui-idle');
    for (const surface of surfaces) surface.inert = false;
    timer = setTimeout(hide, 3000);
  }
  for (const event of ['pointermove', 'pointerdown', 'wheel', 'input', 'change', 'focusin']) {
    container.addEventListener(event, wake, { capture: true, passive: true });
  }
  container.addEventListener('pointerdown', e => pointers.add(e.pointerId));
  for (const event of ['pointerup', 'pointercancel']) {
    window.addEventListener(event, e => {
      if (pointers.delete(e.pointerId)) wake();
    });
  }
  document.addEventListener('keydown', e => {
    if (container.contains(document.activeElement) || e.key === 'Tab') wake();
  }, true);
  window.addEventListener('blur', () => { pointers.clear(); });
  wake();
}
