import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
process.chdir(new URL('..', import.meta.url).pathname);
const md = await readFile('README.md', 'utf8');
const column = async mode => {
  let html = md.replace(/<source[^>]*>/g, '').replace(/-light\.svg/g, `-${mode}.svg`);
  for (const [, path] of [...html.matchAll(/src="([^"]+)"/g)])
    html = html.replace(`src="${path}"`, `src="data:image/svg+xml;base64,${(await readFile(path)).toString('base64')}"`);
  return `<section style="background:${mode === 'dark' ? '#0d1117' : '#fff'}"><div>${html}</div></section>`;
};
const page = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile preview</title><style>body{margin:0;font-family:sans-serif}section{padding:32px 16px}div{max-width:846px;margin:auto}img{height:auto;max-width:100%}</style>${await column('light')}${await column('dark')}`;
await writeFile('profile/preview.html', page);
if (process.argv.includes('--serve'))
  createServer((_, res) => res.setHeader('content-type', 'text/html').end(page)).listen(4173, () => console.log('Preview: http://localhost:4173'));
else console.log('Wrote profile/preview.html');
