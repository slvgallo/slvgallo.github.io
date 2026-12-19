const { parseFragment } = require('parse5');
const { escapeHtml, urlAttribute } = require('./html');

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

function plainText(node) {
  if (node.nodeName === '#text') return node.value;
  if (['script', 'style', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(node.tagName)) return '';
  if (node.tagName === 'br') return '\n';
  const text = (node.childNodes || []).map(plainText).join('');
  return ['p', 'div', 'section'].includes(node.tagName) ? '\n' + text + '\n' : text;
}

function summary(work, fragment) {
  // External statements may contain bilingual headings and technical data.
  const statement = fragment?.match(/<div[^>]*class="project-desc-lang lang-en"[^>]*>([\s\S]*?)<\/div>/i)?.[1];
  const source = work.metaDescription?.trim() || work.desc_en || statement || fragment || work.desc || '';
  const lines = plainText(parseFragment(source)).split(/\n+/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(line => line && !/^(?:sources?|references?|licen[cs]e|credits?|sampling|copyright)\s*:|^©/i.test(line));
  const text = lines.join(' ');
  if (!text || text === work.title || text === '- slvgallo' || text === 'slvgallo') return '';
  if (work.metaDescription?.trim() || work.presentation === 'self-editing-description') return text;
  const start = lines.findIndex(line => /[.!?]["”)]?$/.test(line));
  if (start < 0) {
    // Catalog entries can be material lists rather than prose.
    const models = lines.filter(line => /^Model:/i.test(line));
    if (models.length) return text.length > 180 ? models.join(' / ') : text;
    return /\d+\s*×\s*\d+/.test(text) ? text : '';
  }
  const [first, second] = sentences.segment(lines.slice(start).join(' '));
  const pair = first.segment + (second?.segment || '');
  return (pair.length <= 180 || statement ? pair : first.segment).trim();
}

function metadata({ title, description, image }, pathname, canonical = true) {
  const url = urlAttribute(new URL(pathname, 'https://slvgallo.github.io').href);
  const name = escapeHtml(title);
  const desc = escapeHtml(description);
  const src = urlAttribute(image);
  return [
    `<title>${name}</title>`,
    canonical && `<link rel="canonical" href="${url}">`,
    desc && `<meta name="description" content="${desc}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="slvgallo">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${name}">`,
    desc && `<meta property="og:description" content="${desc}">`,
    `<meta property="og:image" content="${src}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:url" content="${url}">`,
    `<meta name="twitter:title" content="${name}">`,
    desc && `<meta name="twitter:description" content="${desc}">`,
    `<meta name="twitter:image" content="${src}">`
  ].filter(Boolean).join('\n  ');
}

// Replace only the title span. Re-serializing an app can alter inline code.
function applyAppMetadata(html, tags, file) {
  const head = html.split(/<\/head>/i, 1)[0];
  const nodes = parseFragment(head, { sourceCodeLocationInfo: true }).childNodes;
  const titles = nodes.filter(node => node.tagName === 'title');
  if (titles.length !== 1 || !titles[0].sourceCodeLocation?.endTag) {
    throw Error('Expected one app title: ' + file);
  }
  for (const node of nodes.filter(node => node.tagName === 'meta')) {
    const key = node.attrs.find(attr => ['name', 'property'].includes(attr.name))?.value;
    if (key && /^(?:description|(?:og|twitter):(?:title|url|description|image|image:width|image:height|site_name|type|card))$/i.test(key)) {
      throw Error('Duplicate app metadata: ' + file + ' ' + key);
    }
  }
  const { startOffset, endOffset } = titles[0].sourceCodeLocation;
  return html.slice(0, startOffset) + tags + html.slice(endOffset);
}

module.exports = { summary, metadata, applyAppMetadata };
