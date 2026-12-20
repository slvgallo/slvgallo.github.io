// Listen only while the dialog is open, including the surrounding work page.
export function showInformation(dialog) {
  if (dialog.open) return;
  dialog.showModal();
  const listeners = new AbortController();
  const options = { capture: true, signal: listeners.signal };
  dialog.addEventListener('close', () => listeners.abort(), { once: true });

  function outside(point) {
    const rect = dialog.getBoundingClientRect();
    return point.clientX < rect.left || point.clientX >= rect.right ||
      point.clientY < rect.top || point.clientY >= rect.bottom;
  }

  let mouseOutside = false;
  dialog.addEventListener('pointerdown', event => {
    mouseOutside = event.target === dialog && outside(event);
  }, options);
  dialog.addEventListener('click', event => {
    if (mouseOutside && event.target === dialog && outside(event)) dialog.close();
    mouseOutside = false;
  }, options);

  function watchTaps(target, onBackdrop) {
    let start;
    target.addEventListener('touchstart', event => {
      const point = event.touches[0];
      start = event.touches.length === 1 &&
        (!onBackdrop || (event.target === dialog && outside(point))) ? point : null;
    }, options);
    function cancel() { start = null; }
    target.addEventListener('touchcancel', cancel, options);
    target.addEventListener('touchmove', event => {
      const point = event.touches[0];
      if (start && Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) > 10) cancel();
    }, options);
    target.addEventListener('touchend', event => {
      const point = event.changedTouches[0];
      if (!start || point.identifier !== start.identifier) return;
      cancel();
      if (onBackdrop && !outside(point)) return;
      // Avoid a synthetic click on the instrument underneath the backdrop.
      if (onBackdrop) event.preventDefault();
      dialog.close();
    }, { ...options, passive: false });
  }
  watchTaps(document, true);
  const parentDocument = window.frameElement?.ownerDocument;
  if (parentDocument) watchTaps(parentDocument, false);
}
