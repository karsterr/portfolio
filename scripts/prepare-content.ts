import './env.ts';
import { access, copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { prepareContent } from './content-pipeline.ts';
import { prepareBrand } from './brand.ts';

async function exists(target: string) {
  try { await access(target); return true; }
  catch { return false; }
}

async function resolveContentDir() {
  if (process.env.CONTENT_DIR) return process.env.CONTENT_DIR;
  if (await exists('content/settings.json')) return 'content';
  return '.local/content';
}

async function prepareStaticAssets() {
  if (await exists('src/assets/cv')) {
    await mkdir('.generated/public/cv', { recursive: true });
    for (const file of (await readdir('src/assets/cv')).sort()) {
      if (file.endsWith('.pdf')) await copyFile(path.join('src/assets/cv', file), path.join('.generated/public/cv', file));
    }
  }
  if (await exists('ops/cloudflare-headers')) {
    await copyFile('ops/cloudflare-headers', '.generated/public/_headers');
  }
  if (await exists('ops/cloudflare-redirects')) {
    await copyFile('ops/cloudflare-redirects', '.generated/public/_redirects');
  }
}

try {
  const sourceDir = await resolveContentDir();
  const result = await prepareContent(sourceDir, '.generated');
  await prepareBrand('.generated/public/brand');
  await prepareStaticAssets();
  console.log(`Public build girdisi (${sourceDir}): ${result.count} içerik, ${result.mediaCount} medya.`);
} catch (error) {
  console.error('İçerik hazırlanamadı. İlk kurulum: npm run setup:example veya content/ dizinini doğrulayın.');
  console.error(error instanceof Error ? error.message : 'Bilinmeyen içerik hatası.');
  process.exitCode = 1;
}
