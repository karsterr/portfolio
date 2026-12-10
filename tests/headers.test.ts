import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('cloudflare-headers sets HSTS cleanly alongside core security headers', async () => {
  const raw = await readFile('ops/cloudflare-headers', 'utf8');
  const lines = raw.split(/\r?\n/);

  const blocks = new Map<string, string[]>();
  let currentPath: string | null = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!line.startsWith(' ') && !line.startsWith('\t')) {
      currentPath = line.trim();
      blocks.set(currentPath, []);
      continue;
    }
    assert.ok(currentPath !== null, `Orphan header directive before path rule: ${line}`);
    const directive = line.trim();
    assert.ok(
      directive.startsWith('! ') || /^[^:\s]+:\s+\S/.test(directive),
      `Malformed Cloudflare _headers directive: ${directive}`,
    );
    blocks.get(currentPath)!.push(directive);
  }

  const rootHeaders = blocks.get('/*');
  assert.ok(rootHeaders, 'Missing root /* header block');
  assert.ok(
    rootHeaders.includes('Strict-Transport-Security: max-age=31536000; includeSubDomains'),
    'Missing expected Strict-Transport-Security header under /*',
  );
  for (const directive of rootHeaders) {
    if (directive.toLowerCase().startsWith('strict-transport-security:')) {
      assert.doesNotMatch(directive, /\bpreload\b/i, 'HSTS should not include preload unless explicitly requested');
    }
  }
  assert.ok(rootHeaders.includes('X-Content-Type-Options: nosniff'));
  assert.ok(rootHeaders.includes('X-Frame-Options: DENY'));
  assert.ok(blocks.get('/404')?.includes('X-Robots-Tag: noindex, nofollow'));
  assert.ok(blocks.get('/404.html')?.includes('X-Robots-Tag: noindex, nofollow'));
});

test('cloudflare-redirects and wrangler.jsonc enforce canonical root redirect and disable workers.dev mirror', async () => {
  const redirects = await readFile('ops/cloudflare-redirects', 'utf8');
  assert.match(redirects, /^\/\s+\/en\/\s+301$/m, 'Root / must 301 redirect to /en/');
  assert.match(redirects, /^\/index\.html\s+\/en\/\s+301$/m, '/index.html must 301 redirect to /en/');

  const caddy = await readFile('ops/Caddyfile', 'utf8');
  assert.match(caddy, /^\s*redir \/ \/en\/ 301$/m, 'Caddyfile must 301 redirect / to /en/');

  const wrangler = JSON.parse(await readFile('wrangler.jsonc', 'utf8')) as {
    workers_dev?: boolean;
    preview_urls?: boolean;
  };
  assert.equal(wrangler.workers_dev, false, 'wrangler.jsonc must disable workers.dev duplicate mirror');
  assert.equal(wrangler.preview_urls, false, 'wrangler.jsonc must disable preview_urls duplicate mirror');
});

test('project metadata stays aligned with upstream repositories', async () => {
  for (const file of ['content/projects/sentiment-en.mdoc', 'content/projects/sentiment-tr.mdoc']) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /\bDuckDB\b/i, `${file} should not list stale DuckDB tag`);
  }

  for (const file of ['content/projects/nuvix-en.mdoc', 'content/projects/nuvix-tr.mdoc']) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /\bC#\s*12\b/i, `${file} should not list stale C# 12 version`);
    assert.match(text, /\.NET 10 NativeAOT/, `${file} should reflect .NET 10 NativeAOT`);
  }
});
