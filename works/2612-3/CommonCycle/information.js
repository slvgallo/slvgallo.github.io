import { showInformation } from '../../../js/information-dialog.js';

const button = document.querySelector('#information');
const dialog = document.querySelector('#information-dialog');
const text = document.querySelector('#information-text');
let loading;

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
  showInformation(dialog);
  loading ??= loadDescription().catch(() => {
    loading = undefined;
    text.textContent = 'Description unavailable.';
  });
});
