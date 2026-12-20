// Measure each document independently so embedded works fit their own frame.
(() => {
  const root = document.documentElement;
  const viewport = window.visualViewport;
  const embedded = window !== window.top;
  let frame = 0;
  let previousHeight;
  let previousBottom;

  function measure() {
    frame = 0;
    const useVisualViewport = !embedded && viewport && viewport.scale === 1;
    const height = Math.floor(useVisualViewport ? viewport.height : window.innerHeight);
    if (height <= 0) return;
    const bottom = useVisualViewport
      ? Math.max(0, Math.round(root.clientHeight - viewport.offsetTop - viewport.height))
      : 0;

    if (height !== previousHeight) {
      root.style.setProperty('--work-viewport-height', height + 'px');
      previousHeight = height;
    }
    if (bottom !== previousBottom) {
      root.style.setProperty('--work-viewport-bottom', bottom + 'px');
      previousBottom = bottom;
    }
  }

  function requestMeasure() {
    if (!frame) frame = requestAnimationFrame(measure);
  }

  measure();
  window.addEventListener('resize', requestMeasure);
  window.addEventListener('pageshow', requestMeasure);
  document.addEventListener('fullscreenchange', requestMeasure);
  if (!embedded) {
    viewport?.addEventListener('resize', requestMeasure);
    viewport?.addEventListener('scroll', requestMeasure);
  }
})();
