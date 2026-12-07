const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SiteBuilder } = require('./build');
const works = require('../data/works.json');
test('3D viewers defer requests and replace all Sketchfab embeds', () => {
  const pilots = works.filter(work => work.media?.some(media => media.type === 'viewer3d'));
  assert.deepEqual(pilots.map(work => work.id), ['2611-1', '2210-2', '1507-1', '1407-4', '1407-3', '1407-2', '1401-1']);
  assert.equal(works.filter(work => work.media?.some(media => media.type === 'sketchfab')).length, 0);
  const builder = new SiteBuilder();
  const html = builder.generateMediaHTML(pilots.find(work => work.id === '1407-4').media[1], false, 'FAT');
  assert.match(html, /data-viewer-src=/);
  assert.match(html, /viewers\/3d\/index.html/);
  assert.match(html, /config=%2Fworks%2F1407-4%2Fviewer.json/);
  assert.doesNotMatch(html.match(/<iframe[^>]*>/)[0], /\ssrc=/);
  assert.match(html, /aria-label="Explore 3D model"/);
  assert.throws(() => builder.generateMediaHTML({ type: 'viewer3d', src: 'javascript:alert(1)' }));
});

const vm = require('node:vm');
const fs = require('node:fs');
// Exercise the actual host controller without a browser/WebGL dependency.
function controller() {
  class Element extends EventTarget {
    constructor(tag = 'div') {
      super(); this.tag = tag; this.children = []; this.attrs = new Map();
      this.style = {}; this.dataset = {}; this.classList = { add() {}, remove() {} };
      if (tag === 'iframe') this.contentWindow = { messages: [], postMessage(data) { this.messages.push(data); } };
    }
    append(...children) { for (const child of children) { child.remove(); child.parent = this; this.children.push(child); } }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
    set innerHTML(value) { this.append(new Element('button')); }
    querySelector(tag) { return this.children.find(child => child.tag === tag); }
    setAttribute(key, value) { this.attrs.set(key, value); }
    getAttribute(key) { return this.attrs.get(key) ?? null; }
    removeAttribute(key) { this.attrs.delete(key); if (key === 'style') this.style = {}; }
    hasAttribute(key) { return this.attrs.has(key); }
    set src(value) { this.attrs.set('src', value); }
    get src() { return this.attrs.get('src'); }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
  }
  const slot = new Element(); slot.dataset.viewerSrc = '../viewers/3d/index.html?model=/works/1407-4/model.glb&config=/works/1407-4/viewer.json&embed=1';
  const preview = new Element('iframe'), open = new Element('button'); slot.append(preview, open);
  const document = { body: new Element('body'), documentElement: new Element(), createElement: tag => new Element(tag), querySelectorAll: () => [slot] };
  const window = new EventTarget(); Object.assign(window, { scrollX: 0, scrollY: 720, scrollTo(position) { this.scrollX = position.left; this.scrollY = position.top; } });
  const timers = new Map(); let timer = 0, intersect;
  class IntersectionObserver { constructor(callback) { intersect = callback; } observe() {} disconnect() {} }
  window.IntersectionObserver = IntersectionObserver;
  vm.runInNewContext(fs.readFileSync(require.resolve('../js/viewer3d.js'), 'utf8'), {
    window, document, location: { href: 'http://localhost/works/1407-4.html', origin: 'http://localhost' },
    URL, IntersectionObserver, setTimeout(callback) { timers.set(++timer, callback); return timer; }, clearTimeout(id) { timers.delete(id); }
  });
  function message(frame, type, origin = 'http://localhost', extra = {}) {
    const event = new Event('message'); Object.assign(event, { source: frame.contentWindow, origin, data: { type, ...extra } }); window.dispatchEvent(event);
  }
  return { slot, preview, open, document, window, message, intersect: () => intersect([{ isIntersecting: true }]), click: element => element.dispatchEvent(new Event('click')) };
}

test('viewer loads near viewport, recovers errors, validates messages and restores scrolling', () => {
  const c = controller();
  assert.equal(c.preview.src, undefined);
  c.intersect();
  assert.equal(new URL(c.preview.src).searchParams.get('preview'), '1');
  const feedback = c.slot.children.at(-1);
  c.message(c.preview, 'viewer-error', 'https://untrusted.example');
  assert.equal(feedback.hidden, true);
  c.message(c.preview, 'viewer-error');
  assert.equal(feedback.hidden, false);
  c.click(feedback.querySelector('button'));
  assert.equal(feedback.hidden, true);
  c.click(c.open);
  const dialog = c.document.body.children[0];
  const expanded = dialog.querySelector('iframe');
  assert.equal(dialog.open, true);
  assert.equal(c.document.body.style.position, 'fixed');
  assert.equal(c.preview.style.display, 'none');
  assert.equal(new URL(expanded.src).searchParams.has('preview'), false);
  c.message(c.preview, 'viewer-close');
  assert.equal(dialog.open, true);
  c.message(expanded, 'viewer-close');
  assert.equal(dialog.open, false);
  assert.equal(dialog.querySelector('iframe'), undefined);
  assert.equal(c.document.body.style.position, undefined);
  assert.equal(c.window.scrollY, 720);
  assert.equal(c.document.activeElement, c.open);
  assert.equal(c.preview.style.display, '');
});


test('inline and expanded views exchange settings only through trusted frames', () => {
  const c = controller();
  c.intersect();
  const state = { fields: { background: '#ffffff', 'override-color': false }, autoRotate: false };
  c.message(c.preview, 'viewer-state', 'http://localhost', { state });
  c.click(c.open);
  const dialog = c.document.body.children[0];
  const expanded = dialog.querySelector('iframe');
  c.message(expanded, 'viewer-ready');
  assert.equal(expanded.contentWindow.messages[0].state, state);
  const changed = { ...state, autoRotate: true };
  c.message(expanded, 'viewer-state', 'https://untrusted.example', { state: changed });
  assert.equal(c.preview.contentWindow.messages.length, 0);
  c.message(expanded, 'viewer-state', 'http://localhost', { state: changed });
  assert.equal(c.preview.contentWindow.messages[0].state, changed);
});

test('directional shadows use a tight high-resolution shadow camera', () => {
  const source = fs.readFileSync(require.resolve('../viewers/3d/js/viewer.js'), 'utf8');
  assert.match(source, /THREE\.VSMShadowMap/);
  assert.match(source, /shadow\.mapSize\.set\(4096, 4096\)/);
  assert.match(source, /left: -3, right: 3, top: 3, bottom: -3/);
  assert.match(source, /shadow\.blurSamples = 12/);
  assert.match(source, /mesh\.castShadow = true/);
});
