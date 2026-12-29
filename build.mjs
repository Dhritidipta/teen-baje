// Bundles src/ into one self-contained page, dist/index.html, that also opens with a double-click.
// The files in public/ go beside it, so that the website can be installed as an app.
import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const OUTPUT = 'dist/index.html';
const FONTS = 'src/fonts';

async function bundle(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
    charset: 'utf8',
    format: 'iife',
    target: 'es2022',
    loader: { '.woff2': 'dataurl' },
  });
  return result.outputFiles[0].text.trim();
}

/** The fonts end up inside the page, and their licence asks to travel with them. */
async function fontLicences() {
  const files = (await readdir(FONTS)).filter((name) => name.endsWith('.txt')).sort();
  const texts = await Promise.all(files.map((name) => readFile(`${FONTS}/${name}`, 'utf8')));
  return `<!--\nThe fonts in this page are used under these licences.\n\n${texts.join('\n\n').replaceAll('-->', '')}\n-->`;
}

const [template, script, styles, licences] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  bundle('src/main.js'),
  bundle('src/style.css'),
  fontLicences(),
]);

// Function replacements, because `$&` in minified code is special in a string one.
const html = template
  .replaceAll('\r\n', '\n')
  .replace('<!-- styles -->', () => `<style>${styles}</style>`)
  .replace('<!-- script -->', () => `<script>${script.replaceAll('</script', '<\\/script')}</script>\n${licences}`);

await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });
await writeFile(OUTPUT, html);
console.log(`${OUTPUT}: ${(html.length / 1024).toFixed(0)} KB`);
