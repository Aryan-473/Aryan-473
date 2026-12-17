import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
const dir = new URL('cards/', import.meta.url);
const files = (await readdir(dir)).filter(f => f.endsWith('.svg'));
for (const f of files) await sharp(await readFile(new URL(f, dir))).png().toBuffer(); // throws on invalid SVG
console.log(`${files.length} SVGs are valid`);
