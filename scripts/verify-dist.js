import fs from 'node:fs';
import path from 'node:path';

const base = '/kskrportfolio/';
const dist = path.resolve('dist');
const htmlPath = path.join(dist, 'index.html');

if (!fs.existsSync(htmlPath)) {
  throw new Error('dist/index.html was not generated');
}

const html = fs.readFileSync(htmlPath, 'utf8');
if (!html.includes('id="root"')) {
  throw new Error('dist/index.html is missing the React root');
}

function assertExists(file, reference) {
  if (!file.startsWith(`${dist}${path.sep}`) || !fs.existsSync(file)) {
    throw new Error(`Missing local asset ${reference}`);
  }
}

const localFiles = [];
for (const [, ref] of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref)) continue;

  const url = new URL(ref, `https://pages.invalid${base}`);
  if (!url.pathname.startsWith(base)) {
    throw new Error(`Local HTML reference is outside ${base}: ${ref}`);
  }

  const file = path.resolve(dist, decodeURIComponent(url.pathname.slice(base.length)));
  assertExists(file, ref);
  localFiles.push(file);
}

if (!localFiles.some(file => file.endsWith('.js'))) {
  throw new Error('No JavaScript entry was referenced by dist/index.html');
}
if (!localFiles.some(file => file.endsWith('.css'))) {
  throw new Error('No CSS asset was referenced by dist/index.html');
}

for (const cssFile of localFiles.filter(file => file.endsWith('.css'))) {
  const css = fs.readFileSync(cssFile, 'utf8');
  for (const [, ref] of css.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g)) {
    if (/^(?:data:|[a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref)) continue;

    const cssDirectory = path.relative(dist, path.dirname(cssFile)).split(path.sep).join('/');
    const cssBase = `https://pages.invalid/${cssDirectory ? `${cssDirectory}/` : ''}`;
    const url = new URL(ref, cssBase);
    if (url.origin !== 'https://pages.invalid') continue;
    if (ref.startsWith('/') && !url.pathname.startsWith(base)) {
      throw new Error(`Absolute CSS reference is outside ${base}: ${ref}`);
    }

    const assetPath = ref.startsWith('/')
      ? url.pathname.slice(base.length)
      : url.pathname.slice(1);
    const file = path.resolve(dist, decodeURIComponent(assetPath));
    assertExists(file, ref);
  }
}

for (const file of [htmlPath, ...localFiles.filter(file => /\.(?:js|css)$/.test(file))]) {
  const content = fs.readFileSync(file, 'utf8');
  if (/\/kskreddy\/assets\//.test(content)) {
    throw new Error(`Old repository asset path found in ${file}`);
  }
}

console.log(`Verified ${localFiles.length} local HTML assets under ${base}`);
