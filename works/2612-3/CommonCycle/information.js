const button = document.querySelector('#information');
const dialog = document.querySelector('#information-dialog');
const text = document.querySelector('#information-text');
let loading;
let pressedOutside = false;

function isOutside(event) {
  if (event.target !== dialog) return false;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return event.clientX < left || event.clientX >= right
    || event.clientY < top || event.clientY >= bottom;
}

dialog.addEventListener('pointerdown', event => {
  pressedOutside = isOutside(event);
});
dialog.addEventListener('click', event => {
  if (pressedOutside && isOutside(event)) dialog.close();
  pressedOutside = false;
});

async function loadDescription() {
  text.textContent = 'Loading…';
  const response = await fetch(new URL('./description.html', import.meta.url));
  if (!response.ok) throw new Error('Description request failed');
  const template = document.createElement('template');
  template.innerHTML = await response.text();
  for (const section of template.content.querySelectorAll('.lang-ja')) {
    section.remove();
  }
  text.replaceChildren(template.content);
}

button.addEventListener('click', () => {
  pressedOutside = false;
  dialog.showModal();
  loading ??= loadDescription().catch(() => {
    loading = undefined;
    text.textContent = 'Description unavailable.';
  });
});
