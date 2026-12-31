import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const standalone = new URL('../index.html', import.meta.url);
const styles = '\n' + read('../src/board.css');
const scripts = ['media-import', 'model', 'sheet-import', 'ranking', 'sample', 'category-views', 'app', 'favorite-days', 'workflows']
  .map(name => '\n' + read(`../src/${name}.js`));
const hash = content => `'sha256-${createHash('sha256').update(content).digest('base64')}'`;
const policy = [
  "default-src 'none'",
  `script-src ${scripts.map(hash).join(' ')}`,
  `style-src ${hash(styles)}`,
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
const output = read('../src/shell.html')
  .replace('<!-- VERSION -->', () => `<meta name="generator" content="Yearly Favorites v${JSON.parse(read('../package.json')).version}">`)
  .replace('<!-- LICENSE -->', () => `<!--\n${read('../LICENSE').trimEnd()}\n-->`)
  .replace('<!-- CONTENT SECURITY POLICY -->', () => `<meta http-equiv="Content-Security-Policy" content="${policy}">`)
  .replace('<!-- STYLES -->', () => `<style>${styles}</style>`)
  .replace('<!-- SCRIPTS -->', () => scripts.map(script => `<script>${script}</script>`).join('\n'));

if (process.argv.includes('--check')) {
  if (read('../index.html') !== output) {
    console.error('index.html is out of date. Run npm run build.');
    process.exitCode = 1;
  }
} else {
  writeFileSync(standalone, output);
}
