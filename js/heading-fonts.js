const headingSelector = 'h1, h2, h3';
const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

function updateHeading(heading) {
  heading.classList.toggle('heading-ja', japanese.test(heading.textContent));
}

document.querySelectorAll(headingSelector).forEach(updateHeading);

// Update only headings affected by a content change, including newly rendered works.
const observer = new MutationObserver((records) => {
  const headings = new Set();
  for (const { target, addedNodes } of records) {
    const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    const heading = element?.closest(headingSelector);
    if (heading) headings.add(heading);

    for (const node of addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches(headingSelector)) headings.add(node);
      node.querySelectorAll(headingSelector).forEach((item) => headings.add(item));
    }
  }
  headings.forEach(updateHeading);
});

observer.observe(document.body, { childList: true, characterData: true, subtree: true });
