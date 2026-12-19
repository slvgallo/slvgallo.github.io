// Load the local viewer only when its slot approaches the viewport.
for (const slot of document.querySelectorAll('.viewer3d')) {
  const preview = slot.querySelector('iframe');
  const open = slot.querySelector('button');
  const dialog = document.createElement('dialog');
  dialog.className = 'viewer3d-dialog';
  dialog.setAttribute('aria-label', '3D model');
  dialog.innerHTML = '<button type="button" class="viewer3d-close" aria-label="Close 3D view" title="Close">×</button>';
  document.body.append(dialog);
  const close = dialog.querySelector('button');
  let expanded, timer, scrollPosition, bodyStyle, previousOverflow, viewerState;
  const feedback = document.createElement('div');
  feedback.className = 'viewer3d-feedback';
  feedback.setAttribute('role', 'status');
  feedback.hidden = true;
  const message = document.createElement('span');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Retry';
  feedback.append(message, retry);
  slot.append(feedback);
  const pending = new Map();
  function report(frame, failed = false) {
    clearTimeout(pending.get(frame));
    pending.delete(frame);
    // Ignore inline completion while the interactive view is open.
    if (frame !== (expanded || preview)) return;
    const fallback = frame === preview ? open : close;
    if (!failed && document.activeElement === fallback) frame.focus();
    fallback.hidden = !failed;
    feedback.hidden = !failed;
    message.textContent = 'Could not load the 3D model. ';
  }
  function start(frame, isPreview = false) {
    const url = new URL(slot.dataset.viewerSrc, location.href);
    if (isPreview) url.searchParams.set('preview', '1');
    feedback.hidden = true;
    clearTimeout(pending.get(frame));
    pending.set(frame, setTimeout(() => report(frame, true), 45000));
    frame.src = url.href;
  }
  retry.addEventListener('click', () => start(expanded || preview, !expanded));
  function wake() {
    slot.classList.remove('is-idle');
    dialog.classList.remove('is-idle');
    clearTimeout(timer);
    timer = setTimeout(() => {
      slot.classList.add('is-idle');
      dialog.classList.add('is-idle');
    }, 3000);
  }
  for (const event of ['pointermove', 'pointerdown', 'focusin', 'keydown']) {
    slot.addEventListener(event, wake, { passive: true });
    dialog.addEventListener(event, wake, { passive: true });
  }
  function load() { if (!preview.hasAttribute('src')) start(preview, true); }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { load(); observer.disconnect(); }
    }, { rootMargin: '200px' });
    observer.observe(slot);
  } else load();
  open.addEventListener('click', () => {
    expanded = document.createElement('iframe');
    expanded.title = 'Interactive 3D model';
    close.hidden = false;
    start(expanded);
    dialog.append(expanded, feedback);
    previousOverflow = document.documentElement.style.overflow;
    scrollPosition = { x: window.scrollX, y: window.scrollY };
    bodyStyle = document.body.getAttribute('style');
    Object.assign(document.body.style, { position: 'fixed', top: `-${scrollPosition.y}px`, left: `-${scrollPosition.x}px`, width: '100%' });
    document.documentElement.style.overflow = 'hidden';
    preview.style.display = 'none';
    dialog.showModal();
    window.gtag?.('event', 'viewer_3d_open');
    close.focus();
    wake();
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearTimeout(pending.get(expanded));
    pending.delete(expanded);
    expanded?.remove();
    slot.append(feedback);
    feedback.hidden = true;
    expanded = null;
    document.documentElement.style.overflow = previousOverflow;
    if (bodyStyle === null) document.body.removeAttribute('style');
    else document.body.setAttribute('style', bodyStyle);
    window.scrollTo({ left: scrollPosition.x, top: scrollPosition.y, behavior: 'instant' });
    preview.style.display = '';
    (open.hidden ? preview : open).focus({ preventScroll: true });
    wake();
  });
  window.addEventListener('message', event => {
    if (event.origin !== location.origin) return;
    const frame = [preview, expanded].find(frame => frame && event.source === frame.contentWindow);
    if (!frame) return;
    if (event.data?.type === 'viewer-ready') {
      report(frame);
      if (viewerState) frame.contentWindow.postMessage({ type: 'viewer-restore', state: viewerState }, location.origin);
    }
    if (event.data?.type === 'viewer-state') {
      viewerState = event.data.state;
      const other = frame === preview ? expanded : preview;
      other?.contentWindow.postMessage({ type: 'viewer-restore', state: viewerState }, location.origin);
    }
    if (event.data?.type === 'viewer-expand' && frame === preview && !expanded) open.click();
    if (event.data?.type === 'viewer-active') wake();
    if (event.data?.type === 'viewer-error') report(frame, true);
    if (frame !== expanded) return;
    if (event.data?.type === 'viewer-close') dialog.close();
  });
  wake();
}
