const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { gunzipSync, inflateRawSync } = require('node:zlib');
const { excludedPublicationPath } = require('./publish-paths');

const root = path.resolve(__dirname, '..');
const limit = 20 * 1024 * 1024;
const args = process.argv.slice(2);
const mode = args[0];
if (args.length > 1 || (mode && !['--all', '--dist'].includes(mode))) {
  console.error('Usage: npm run check:publish -- [--all | --dist]');
  process.exit(2);
}

let policy = {};
const config = process.env.PUBLISH_PRIVACY_CONFIG;
if (config && (mode !== '--dist' || !process.env.CI)) {
  try {
    const absolute = fs.realpathSync(config);
    const relative = path.relative(root, absolute);
    if (!absolute || !relative.startsWith('..' + path.sep)) throw Error();
    policy = JSON.parse(fs.readFileSync(absolute, 'utf8'));
    for (const field of ['privateTerms', 'publicEmails']) {
      if (policy[field] !== undefined && (!Array.isArray(policy[field]) ||
          policy[field].some(value => typeof value !== 'string' || value.length < 2))) throw Error();
    }
  } catch {
    console.error('STOP: invalid or in-repository privacy configuration');
    process.exit(2);
  }
}
const terms = (policy.privateTerms || []).map(value => value.toLowerCase());
const emails = new Set((policy.publicEmails || []).map(value => value.toLowerCase()));
const problems = new Set();
let stopped = false;
let checked = 0;
const limits = new Set();
const reviewedCredit = {
  filename: 'viewers/3d/js/lib/three/addons/libs/meshopt_decoder.module.js',
  sha256: '01f48524f4bac6141eaba07e94cc36e7ee56f311796fa6117c159842941b0468'
};
const reviewedDictionary = {
  filename: 'works/2610-1/vendor/kuromoji/dict/tid_pos.dat.gz',
  sha256: '60dbfc99a6ab993f30c5dab648bec6ad7f9aaefa5c14e1843837d95e509f8895'
};
const metadataExtensions = /\.(?:png|jpe?g|webp|tiff?|heic|pdf|svg|fbx|glb|gltf|obj|mtl|mp3|wav|flac|m4a|mp4|mov|ogg|webm|psd|ai|blend|c4d|3dm)$/i;
const binaryExtensions = /\.(?:glb|fbx|blend|c4d|3dm|psd|avi|mov|mp4|mp3|wav|ico|png|jpe?g|webp|pdf|tiff?|heic|flac|m4a|ogg|webm|wasm|woff2?|ttf|bin)$/i;
const exiftool = spawnSync('exiftool', ['-ver'], { stdio: 'ignore' }).status === 0;

function report(severity, filename, rule) {
  // Diagnostics do not include matched values or archive member names.
  let label = filename.replace(/[\u0000-\u001f\u007f]/g, '?');
  if (terms.some(term => label.toLowerCase().includes(term)) || /[^/\s]+@[^/\s]+/.test(label)) {
    label = '[redacted filename]';
  }
  problems.add(`${severity} ${label} — ${rule}`);
  if (severity === 'STOP') stopped = true;
}

function scanText(text, filename, binary, externalRefs, creditReviewed = false) {
  const privateKey = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/;
  const token = /\b(?:gh[pousr]_[a-zA-Z0-9]{25,}|github_pat_[a-zA-Z0-9_]{40,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{35}|sk_(?:live|test)_[A-Za-z0-9]{16,}|sk-proj-[\w-]{30,}|xox[baprs]-[\w-]{12,})\b/;
  if (privateKey.test(text) || token.test(text) ||
      /\b(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^/\s@:]+:[^/\s@]+@/i.test(text)) {
    report('STOP', filename, 'credential or private key pattern');
  }
  if (/(?:\/(?:Users|home)\/|[A-Z]:[\\/]Users[\\/])[^/\\\s\x00"'<>]+/i.test(text)) {
    report('WARN', filename, 'local absolute path');
  }
  if (/\b(?:password|api[_-]?key|client[_-]?secret|access[_-]?token|session[_-]?id)\s*["']?\s*[:=]\s*["'][^"'\s]{10,}["']/i.test(text)) {
    report('WARN', filename, 'possible credential assignment');
  }
  const lower = text.toLowerCase();
  if (terms.some(term => lower.includes(term))) report('WARN', filename, 'private identity candidate');
  // Arbitrary compressed or binary byte sequences can resemble e-mail addresses.
  if (!binary && [...text.matchAll(/\b[\w.%+-]+@[\w.-]+\.[a-zA-Z]{2,}\b/g)].some(([value]) =>
    !emails.has(value.toLowerCase()) &&
    !/@(?:users\.noreply\.github\.com|example\.(?:com|net|org))$/i.test(value) &&
    value.toLowerCase() !== 'noreply@github.com')) {
    if (creditReviewed) report('INFO', filename, 'reviewed third-party credit (SHA-256 matched)');
    else report('WARN', filename, 'email candidate');
  }
  if (externalRefs && hasAssetReference(text, filename)) {
    report('WARN', filename, 'external or relative asset reference candidate');
  }
}

function hasAssetReference(text, filename) {
  let references = text;
  if (/\.svg$/i.test(filename)) {
    // Only namespace declarations with these exact standard values are exempt.
    references = text.replace(/\s+xmlns(?::[\w.-]+)?\s*=\s*(["'])(?:http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink|XML\/1998\/namespace|1999\/xhtml))\1/g, '');
    const attributes = references.matchAll(/\s+(?:[\w.-]+:)?(?:href|src)\s*=\s*(["'])([^"']*)\1/gi);
    const styles = references.matchAll(/\b(?:url\(\s*|@import\s+)(["']?)([^\s"')]+)\1/gi);
    for (const [, , value] of [...attributes, ...styles]) {
      if (value.trim() && !/^(?:#|data:)/i.test(value.trim())) return true;
    }
  }
  return /(?:https?:\/\/|file:\/\/|(?:^|[\s"'])\.\.\/[\w.-])/im.test(references);
}

function matchesReview(data, review) {
  return createHash('sha256').update(data).digest('hex') === review.sha256;
}

function scanArchive(data, filename, depth) {
  if (depth >= 2) {
    report('WARN', filename, 'nested archive beyond inspection depth');
    return;
  }
  if (data[0] === 0x1f && data[1] === 0x8b) {
    scanData(gunzipSync(data, { maxOutputLength: limit }), filename, depth + 1);
    return;
  }
  if (data.toString('ascii', 257, 262) === 'ustar') {
    let offset = 0;
    while (offset + 512 <= data.length && data[offset] !== 0) {
      const header = data.subarray(offset, offset + 512);
      const member = header.toString('utf8', 0, 100).split('\0')[0];
      const size = parseInt(header.toString('ascii', 124, 136), 8);
      if (!Number.isSafeInteger(size) || size < 0 || offset + 512 + size > data.length) throw Error();
      checkMember(member, filename);
      if (header[156] === 0 || header[156] === 48) {
        scanData(data.subarray(offset + 512, offset + 512 + size), filename, depth + 1);
      } else if (header[156] !== 53) {
        report('WARN', filename, 'special TAR entry requires review');
      }
      offset += 512 + Math.ceil(size / 512) * 512;
    }
    return;
  }

  // Portable ZIP central directory. Read only small stored or deflated members.
  const trailer = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (trailer < 0 || trailer + 22 > data.length) throw Error();
  const count = data.readUInt16LE(trailer + 10);
  let position = data.readUInt32LE(trailer + 16);
  let expanded = 0;
  if (count > 1000 || data.readUInt16LE(trailer + 4) !== 0) throw Error();
  for (let i = 0; i < count; i++) {
    if (data.readUInt32LE(position) !== 0x02014b50) throw Error();
    const flags = data.readUInt16LE(position + 8);
    const method = data.readUInt16LE(position + 10);
    const length = data.readUInt32LE(position + 20);
    const size = data.readUInt32LE(position + 24);
    const nameLength = data.readUInt16LE(position + 28);
    const start = data.readUInt32LE(position + 42);
    const member = data.toString('utf8', position + 46, position + 46 + nameLength);
    position += 46 + nameLength + data.readUInt16LE(position + 30) + data.readUInt16LE(position + 32);
    checkMember(member, filename);
    if (member.endsWith('/')) continue;
    expanded += size;
    if (expanded > limit || flags & 1 || ![0, 8].includes(method)) {
      report('WARN', filename, 'large, encrypted, or unsupported ZIP member skipped');
      continue;
    }
    if (data.readUInt32LE(start) !== 0x04034b50) throw Error();
    const offset = start + 30 + data.readUInt16LE(start + 26) + data.readUInt16LE(start + 28);
    if (offset + length > data.length) throw Error();
    const payload = data.subarray(offset, offset + length);
    const decoded = method === 0 ? payload : inflateRawSync(payload, { maxOutputLength: limit });
    if (decoded.length !== size) throw Error();
    scanData(decoded, filename, depth + 1);
  }
}

function checkMember(name, filename) {
  const normalized = name.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Z]:/i.test(normalized) || normalized.split('/').includes('..') ||
      excludedPublicationPath(path.join(root, normalized), root)) {
    report('STOP', filename, 'unsafe or excluded archive member');
  }
  scanText(normalized, filename, false, false);
}

function scanData(data, filename, depth = 0) {
  const creditReviewed = depth === 0 && filename === reviewedCredit.filename && matchesReview(data, reviewedCredit);
  if (depth === 0 && filename === reviewedDictionary.filename) {
    if (matchesReview(data, reviewedDictionary)) {
      report('INFO', filename, 'reviewed dictionary (SHA-256 matched)');
      limits.add('reviewed Kuromoji dictionary exceeds the 20 MiB expansion limit; contents not rescanned');
      return;
    }
    report('STOP', filename, 'reviewed dictionary hash changed; review the new data');
  }
  const z = data[0] === 0x50 && data[1] === 0x4b && [3, 5].includes(data[2]);
  if (z || (data[0] === 0x1f && data[1] === 0x8b) || data.toString('ascii', 257, 262) === 'ustar') {
    try {
      scanArchive(data, filename, depth);
    } catch {
      report('WARN', filename, 'archive not fully inspected');
    }
    return;
  }
  const binary = data.includes(0);
  const externalRefs = /\.(?:svg|fbx|glb|gltf|obj|mtl|blend|c4d|3dm)$/i.test(filename);
  if (depth === 0 && /\.gl(?:b|tf)$/i.test(filename)) {
    try {
      const jsonBytes = filename.toLowerCase().endsWith('.glb')
        ? data.subarray(20, 20 + data.readUInt32LE(12))
        : data;
      const model = JSON.parse(jsonBytes);
      for (const entry of [...(model.buffers || []), ...(model.images || [])]) {
        if (typeof entry.uri === 'string' && !entry.uri.startsWith('data:')) {
          report('WARN', filename, 'external GLTF asset URI');
          scanText(entry.uri, filename, false, false);
        }
      }
    } catch {
      limits.add('some GLTF asset references could not be parsed');
    }
  }
  const text = data.toString(binary ? 'latin1' : 'utf8');
  scanText(text, filename, binary, externalRefs, creditReviewed);
  if (binary) {
    // Recover ASCII-range UTF-16 strings without treating the entire payload as text.
    for (const match of text.matchAll(/(?:[ -~]\x00){8,}|(?:\x00[ -~]){8,}/g)) {
      scanText(match[0].replaceAll('\x00', ''), filename, true, externalRefs);
    }
    if (!metadataExtensions.test(filename) && !binaryExtensions.test(filename)) {
      limits.add('unrecognized binary format: internal strings only');
    }
  }
}

function isPdfBrowserCreator(filename, key, text) {
  // Require a complete UA with conventional platform and version tokens.
  const chrome = /^Mozilla\/5\.0 \((?:Macintosh; Intel Mac OS X [\d_]+|Windows NT [\d.]+(?:; Win64; x64)?|X11; Linux x86_64)\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) (?:HeadlessChrome|Chrome)\/[\d.]+ Safari\/[\d.]+(?: Edg\/[\d.]+)?$/;
  const safari = /^Mozilla\/5\.0 \(Macintosh; Intel Mac OS X [\d_]+\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) Version\/[\d.]+ Safari\/[\d.]+$/;
  const firefox = /^Mozilla\/5\.0 \((?:Macintosh; Intel Mac OS X [\d._]+|Windows NT [\d.]+(?:; Win64; x64)?|X11; Linux x86_64); rv:[\d.]+\) Gecko\/\d+ Firefox\/[\d.]+$/;
  return /\.pdf$/i.test(filename) && key === 'PDF:Creator' &&
    [chrome, safari, firefox].some(pattern => pattern.test(text));
}

function readMetadata(file, filename) {
  if (!metadataExtensions.test(filename)) return;
  if (!exiftool) {
    limits.add('ExifTool unavailable: structured metadata not scanned');
    return;
  }
  const response = spawnSync('exiftool', [
    '-j', '-G1', '-a', '-Author*', '-Artist*', '-Creator*', '-Owner*',
    '-GPS*', '-SerialNumber*', '-Location*', '-Title', '-Description',
    '-Comment*', '-History*', '-DocumentAncestors', '-Warning', '-Error', file
  ], { encoding: 'utf8', timeout: 8000, maxBuffer: 1024 * 1024 });
  try {
    const [metadata] = JSON.parse(response.stdout);
    const entries = Object.entries(metadata).filter(([key]) => key !== 'SourceFile');
    if (response.status !== 0 || entries.some(([key]) => /ExifTool:(?:Warning|Error)/.test(key))) {
      limits.add('ExifTool could not fully interpret some selected assets');
    }
    for (const [key, item] of entries) {
      if (/ExifTool:/.test(key)) continue;
      const text = typeof item === 'string' ? item : JSON.stringify(item);
      if (/(?:GPS|SerialNumber|Location)/i.test(key)) report('WARN', filename, 'location or device metadata');
      if (/(?:Author|Artist|Creator|Owner)/i.test(key) && text.toLowerCase() !== 'slvgallo') {
        if (isPdfBrowserCreator(filename, key, text)) report('INFO', filename, 'PDF Creator contains browser/OS information');
        else report('WARN', filename, 'creator or owner metadata');
      }
      scanText(text, filename, false, false);
    }
  } catch {
    limits.add('ExifTool could not fully interpret some selected assets');
  }
}

function reportOversize(filename, rule) {
  if (filename === reviewedDictionary.filename) {
    report('STOP', filename, 'reviewed dictionary exceeds the inspection limit; review the new data');
  } else {
    report('WARN', filename, rule);
  }
}

function git(args, fallback) {
  try {
    return execFileSync('git', ['-C', root, ...args], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: limit });
  } catch (error) {
    if (fallback !== undefined) return fallback;
    throw error;
  }
}
const names = buffer => buffer.toString().split('\0').filter(Boolean);

function excludedForScan(filename) {
  return excludedPublicationPath(path.join(root, filename), root) &&
    !['docs/development.md', 'scripts/common-cycle/validation-record.txt'].includes(filename) &&
    !/^works\/2612-3\/(?:README\.md|CommonCycle\/package\.json)$/.test(filename);
}

function inspectFile(base, filename) {
  const file = path.join(base, filename);
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    report('STOP', filename, 'unexpected file type or symbolic link');
    return;
  }
  const real = fs.realpathSync(file);
  if (!real.startsWith(base + path.sep)) {
    report('STOP', filename, 'path resolves outside the inspection root');
    return;
  }
  if (mode === '--dist' ? excludedPublicationPath(file, base) : excludedForScan(filename)) {
    report('STOP', filename, 'excluded publication file');
    return;
  }
  if (stat.size > limit) {
    reportOversize(filename, 'file exceeds 20 MiB; not inspected');
    return;
  }
  if (/\.(?:7z|rar)$/i.test(filename)) report('WARN', filename, 'unsupported archive format');
  const data = fs.readFileSync(file);
  scanData(data, filename);
  readMetadata(file, filename);
  checked++;
}

function walk(base, relative = '') {
  for (const item of fs.readdirSync(path.join(base, relative), { withFileTypes: true })) {
    const name = path.join(relative, item.name);
    if (excludedPublicationPath(path.join(base, name), base)) {
      report('STOP', name, 'excluded publication path');
    } else if (item.isDirectory()) {
      walk(base, name);
    } else {
      inspectFile(base, name);
    }
  }
}

function checkPackage(filename, data) {
  try {
    const document = JSON.parse(data);
    if (filename === 'package.json' && document.private !== true) {
      report('STOP', filename, 'root package must set private: true');
    }
    if (Object.hasOwn(document, 'license') || (filename === 'package-lock.json' &&
        Object.hasOwn(document.packages?.[''] || {}, 'license'))) {
      report('STOP', filename, 'unexpected root license declaration');
    }
  } catch {
    report('STOP', filename, 'invalid root package JSON');
  }
}

try {
  for (const filename of ['package.json', 'package-lock.json']) {
    checkPackage(filename, fs.readFileSync(path.join(root, filename)));
  }
  if (mode === '--dist') {
    const dist = path.join(root, 'dist');
    if (!fs.lstatSync(dist).isDirectory() || !fs.existsSync(path.join(dist, 'index.html'))) {
      throw Error('invalid dist');
    }
    walk(dist);
  } else {
    const staged = names(git(['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z']));
    const upstream = git(['rev-parse', '--verify', '@{upstream}'], Buffer.alloc(0)).toString().trim();
    const base = upstream ? git(['merge-base', 'HEAD', upstream], Buffer.alloc(0)).toString().trim() : '';
    if (!base && mode !== '--all') limits.add('no upstream merge base; inspecting local changes only');
    const files = mode === '--all'
      ? names(git(['ls-files', '--cached', '--others', '--exclude-standard', '-z']))
      : [...names(git(['diff', '--name-only', '--diff-filter=ACMRT', '-z', base || 'HEAD'])),
         ...names(git(['ls-files', '--others', '--exclude-standard', '-z']))];
    for (const name of new Set(files)) {
      const file = path.join(root, name);
      if (fs.existsSync(file) || fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) {
        inspectFile(root, name);
      }
    }
    for (const filename of staged) {
      const entry = git(['ls-files', '--stage', '--', filename]).toString();
      if (entry.startsWith('120000 ') || excludedForScan(filename)) {
        report('STOP', filename, 'excluded or symbolic link in index');
        continue;
      }
      const size = Number(git(['cat-file', '-s', ':' + filename]).toString());
      if (size > limit) {
        reportOversize(filename, 'staged blob exceeds 20 MiB; not inspected');
        continue;
      }
      const blob = git(['show', ':' + filename]);
      scanData(blob, filename);
      if (/^package(?:-lock)?\.json$/.test(filename)) checkPackage(filename, blob);
    }
    if (base) {
      const newObjects = git(['rev-list', '--objects', base + '..HEAD']).toString().split('\n');
      for (const line of newObjects) {
        const separator = line.indexOf(' ');
        if (separator < 0) continue;
        const oid = line.slice(0, separator);
        const filename = line.slice(separator + 1);
        if (git(['cat-file', '-t', oid]).toString().trim() !== 'blob') continue;
        if (excludedForScan(filename)) {
          report('STOP', filename, 'excluded file in a commit after the upstream base');
        }
        if (Number(git(['cat-file', '-s', oid])) > limit) {
          reportOversize(filename, 'committed blob exceeds 20 MiB; not inspected');
        } else {
          const blob = git(['cat-file', 'blob', oid]);
          scanData(blob, filename);
          if (/^package(?:-lock)?\.json$/.test(filename)) checkPackage(filename, blob);
        }
      }
    }
    if (staged.length || base) {
      limits.add('Git blobs: raw content checked; structured metadata is read from working files');
    }
  }
} catch {
  console.error('STOP: input unavailable or inspection could not complete; check Git state and build output');
  process.exit(2);
}

for (const record of problems) console.log(record);
for (const note of limits) console.log('LIMIT — ' + note);
console.log(`Checked ${checked} files; ${problems.size} notices.`);
process.exitCode = stopped ? 1 : 0;
