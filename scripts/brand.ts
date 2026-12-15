import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export async function prepareBrand(output: string) {
  await mkdir(output, { recursive: true });
  const wordmark = (await readFile('src/assets/brand/wordmark.svg', 'utf8'))
    .replace(/var\(--brand-bracket, #769da0\)/g, '#769da0')
    .replace(/var\(--brand-ink, #e2d9da\)/g, '#e2d9da');
  const paths = wordmark.slice(wordmark.indexOf('>') + 1, wordmark.lastIndexOf('</svg>')).trim();
  const favicon = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">',
    '<rect width="256" height="256" fill="#111111"/>',
    '<rect x="0" y="0" width="88" height="6" fill="#769da0"/>',
    '<rect x="88" y="0" width="168" height="6" fill="#285c70"/>',
    `<g transform="translate(15.99 85.10) scale(0.37614)">${paths}</g>`,
    '</svg>',
  ].join('');
  await writeFile(path.join(output, 'favicon.svg'), favicon);
  await sharp(Buffer.from(favicon)).resize(180, 180).png().toFile(path.join(output, 'apple-touch-icon.png'));
  const socialSvg = await readFile('src/assets/brand/social.svg');
  await sharp(socialSvg)
    .resize(1200, 400)
    .webp({ quality: 88 })
    .toFile(path.join(output, 'social.webp'));
}
