// A touch hold uses the same action as a mouse context click.
function addCanvasTouchHold(canvas, removalAt) {
  // Limit selection suppression to the instrument surface.
  const stage = canvas.closest('.stage');
  for (const element of [stage, canvas]) {
    element.style.webkitUserSelect = 'none';
    element.style.userSelect = 'none';
  }
  stage.addEventListener('selectstart', event => event.preventDefault());

  let hold = null;
  let handled = false;
  let touch = false;

  function cancel() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  }

  canvas.addEventListener('pointerdown', event => {
    cancel();
    touch = event.pointerType === 'touch';
    if (!touch || event.isPrimary) handled = false;
    if (!touch || !event.isPrimary) return;
    const remove = removalAt(event);
    if (!remove) return;

    hold = { id: event.pointerId, x: event.clientX, y: event.clientY };
    hold.timer = setTimeout(() => {
      hold = null;
      handled = true;
      remove();
    }, 450);
  });

  canvas.addEventListener('pointermove', event => {
    if (hold?.id === event.pointerId &&
        Math.hypot(event.clientX - hold.x, event.clientY - hold.y) >= 4) cancel();
  });

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (hold?.id === event.pointerId) cancel();
    });
  }

  canvas.addEventListener('click', event => {
    if (!handled) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  canvas.addEventListener('contextmenu', event => {
    if (!touch && event.pointerType !== 'touch') return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
