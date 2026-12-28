// Bundles src/ into one self-contained HTML file that opens with a double-click.
// `--check` builds in memory and fails if the committed file is out of date.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const OUTPUT = 'teen-baje.html';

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

const [template, script, styles] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  bundle('src/main.js'),
  bundle('src/style.css'),
]);

// Function replacements, because `$&` in minified code is special in a string one.
const html = template
  .replaceAll('\r\n', '\n')
  .replace('<!-- styles -->', () => `<style>${styles}</style>`)
  .replace('<!-- script -->', () => `<script>${script.replaceAll('</script', '<\\/script')}</script>`);

if (process.argv.includes('--check')) {
  const committed = await readFile(OUTPUT, 'utf8').catch(() => '');
  if (committed.replaceAll('\r\n', '\n') !== html) {
    console.error(`${OUTPUT} is out of date. Run "npm run build" and commit the result.`);
    process.exit(1);
  }
  console.log(`${OUTPUT} is up to date.`);
} else {
  await writeFile(OUTPUT, html);
  console.log(`${OUTPUT}: ${(html.length / 1024).toFixed(0)} KB`);
}
