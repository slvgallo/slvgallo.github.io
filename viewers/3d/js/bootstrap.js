// Keep failures visible even if WebGL or a module cannot initialize.
import('./main.js').catch(error => {
  console.error(error);
  document.getElementById('status').textContent = '3D is unavailable. Please try again.';
  if (new URLSearchParams(location.search).has('embed')) {
    parent.postMessage({ type: 'viewer-error' }, location.origin);
  }
});
