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
