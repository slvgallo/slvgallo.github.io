const fs = require('node:fs');
const path = require('node:path');

function excludedPublicationPath(filename, root) {
  const segments = path.relative(root, filename).split(path.sep).map(part => part.toLowerCase());
  const excluded = segments.some(part =>
    /^(?:\.git|\.svn|\.hg|\.vscode|\.idea|\.agents|\.codex|\.aws|\.ssh|\.cache|__pycache__|node_modules|backup|backups|audit|privacy-audit\.md|audit-report\.md|validation-record\.txt|\.ds_store|thumbs\.db|desktop\.ini|development\.md|\.npmrc|\.netrc|\.git-credentials|id_rsa|id_ed25519)$/.test(part) ||
    /^(?:\.env(?:\..*)?|[^/]+\.git|git-.+-backup-.*|.+-privacy-audit-.*|dist\.build-.*|~\$.*|\.#[^/]+)$/.test(part) ||
    /\.(?:log|sw[op]|bak|tmp|orig|key|p12|pfx|bundle)$|~$/.test(part)
  );
  if (excluded) return true;
  if (segments.slice(0, 3).join('/') === 'works/2612-5/manuscripts') return true;
  return segments[0] === 'works' && segments[1] === '2612-3' &&
    ['readme.md', 'package.json'].includes(segments.at(-1));
}

function canCopyPublicationPath(source, root) {
  // *.content.html is embedded by the builder. Runtime HTML remains available.
  return !source.endsWith('.content.html') && !excludedPublicationPath(source, root) && !fs.lstatSync(source).isSymbolicLink();
}

module.exports = { excludedPublicationPath, canCopyPublicationPath };
