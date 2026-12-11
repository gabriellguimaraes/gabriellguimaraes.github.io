import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { load } from 'cheerio';
import config from '../astro.config.mjs';
import { cv } from '../src/cv.config.ts';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const origin = new URL(config.site).origin;
const base = `${(config.base ?? '/').replace(/\/+$/, '')}/`;

async function build(directory) {
  try {
    await exec(process.execPath, [path.join(root, 'node_modules/astro/bin/astro.mjs'), 'build'], {
      cwd: directory,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
      maxBuffer: 2 * 1024 * 1024,
    });
  } catch (error) {
    throw new Error(`Fixture build failed:\n${error.stdout}\n${error.stderr}`, { cause: error });
  }
}

async function exists(filename) {
  return stat(filename).then(() => true, () => false);
}

async function htmlFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await htmlFiles(filename));
    else if (entry.name.endsWith('.html')) files.push(filename);
  }
  return files;
}

async function checkLocalLinks(dist) {
  for (const filename of await htmlFiles(dist)) {
    const $ = load(await readFile(filename, 'utf8'));
    const relative = path.relative(dist, filename).split(path.sep).join('/').replace(/index\.html$/, '');
    const page = new URL(base + relative, origin);
    const redirect = $('meta[http-equiv="refresh"]').length > 0;
    if (!redirect) {
      assert.equal($('html').attr('lang'), 'en');
      assert.equal($('h1').length, 1);
      assert.ok($('meta[name="description"]').attr('content'));
    }
    assert.ok($('link[rel="canonical"]').attr('href').startsWith(origin + base));

    for (const node of $('a[href], link[rel="stylesheet"], link[rel="icon"], link[rel="alternate"], img[src], script[src]')) {
      const href = $(node).attr('href') ?? $(node).attr('src');
      const url = new URL(href, page);
      if (url.origin !== origin) continue;
      assert.ok(url.pathname.startsWith(base), `${href} escapes the repository base in ${relative}`);
      let target = path.join(dist, decodeURIComponent(url.pathname.slice(base.length)));
      if (url.pathname.endsWith('/')) target = path.join(target, 'index.html');
      assert.ok(await exists(target), `Broken local link ${href} in ${relative}`);
      if (url.hash && target.endsWith('.html')) {
        const destination = load(await readFile(target, 'utf8'));
        const id = decodeURIComponent(url.hash.slice(1));
        assert.ok(destination('[id]').toArray().some((el) => destination(el).attr('id') === id), `Missing anchor ${href}`);
      }
    }
  }
}

test('static publishing works with empty content, posts, and drafts', async (t) => {
  await mkdir(path.join(root, '.cache'), { recursive: true });
  const fixture = await mkdtemp(path.join(root, '.cache', 'site-test-'));
  t.after(async () => {
    if (process.env.KEEP_SITE_TEST_FIXTURE === '1') console.log(`Fixture kept at ${fixture}`);
    else await rm(fixture, { recursive: true, force: true });
  });
  for (const item of ['src', 'public', 'astro.config.mjs', 'tsconfig.json', 'package.json']) {
    await cp(path.join(root, item), path.join(fixture, item), { recursive: true });
  }
  const content = path.join(fixture, 'src/content/blog');
  await rm(content, { recursive: true, force: true });
  await mkdir(content, { recursive: true });
  // Keep these tests independent of the owner's future content edits.
  await writeFile(path.join(fixture, 'src/cv.config.ts'),
    `export const cv = ${JSON.stringify({ ...cv, draft: true, pdf: '', email: '' })};\n`);
  await writeFile(path.join(fixture, 'src/site.config.ts'), `
export const profile = { name: 'Gabriel', role: 'Physicist', description: 'Gabriel — Physicist.', bio: '', links: [] as {label: string; url: string}[] };
export const projects: {title: string; description: string; url: string}[] = [];
export const analytics = { goatCounterUrl: 'https://gabrijel.goatcounter.com' };
`);
  const dist = path.join(fixture, 'dist');

  await t.test('empty collections render and links resolve under the base path', async () => {
    await build(fixture);
    const home = load(await readFile(path.join(dist, 'index.html'), 'utf8'));
    assert.match(home('title').text(), /Curriculum vitae/);
    assert.match(home('.draft-label').text(), /Placeholder content/);
    assert.equal(home('meta[name="robots"]').attr('content'), 'noindex, nofollow');
    assert.equal(home('a[download]').length, 0, 'do not link to a missing CV file');
    assert.equal(home('a[href^="mailto:"]').length, 0, 'do not invent an email address');
    assert.ok(home('a[href="https://gabrjjel.github.io/"]').length > 0);
    assert.equal(home('#visitor-counter').length, 0, 'keep personal-site analytics off the CV');
    for (const id of ['overview', 'research', 'projects', 'experience', 'education', 'publications', 'skills', 'contact']) {
      assert.equal(home(`main #${id}`).length, 1);
    }
    const guestbook = load(await readFile(path.join(dist, 'guestbook/index.html'), 'utf8'));
    assert.equal(guestbook('#HCB_comment_box').attr('data-thread'), origin + base + 'guestbook/');
    assert.equal(guestbook('nav a[aria-current="page"]').text(), 'Guestbook');
    const blog = load(await readFile(path.join(dist, 'blog/index.html'), 'utf8'));
    assert.match(blog('body').text(), /No posts yet/);
    const rss = load(await readFile(path.join(dist, 'rss.xml'), 'utf8'), { xml: true });
    assert.equal(rss('item').length, 0);
    assert.equal(rss('channel > link').text(), origin + base);
    const missing = load(await readFile(path.join(dist, '404.html'), 'utf8'));
    assert.equal(missing('meta[name="robots"]').attr('content'), 'noindex');
    await checkLocalLinks(dist);
  });

  await t.test('posts sort newest first; drafts have no page, listing, or feed item', async () => {
    await mkdir(path.join(content, 'notes'));
    for (const [name, title, date, draft] of [
      ['oldest', 'Oldest post', '2025-01-01', false],
      ['middle', 'Middle post', '2025-06-02', false],
      ['notes/newer', 'Newer post', '2025-10-03', false],
      ['newest', 'Newest post', '2025-11-04', undefined],
      ['secret', 'Unpublished draft sentinel', '2025-12-05', true],
    ]) {
      await writeFile(path.join(content, `${name}.md`), `---\ntitle: '${title}'\ndescription: 'A fixture post.'\npubDate: ${date}\n${draft === undefined ? '' : `draft: ${draft}\n`}---\n\n## A heading\n\nA **Markdown** paragraph.\n\n\`\`\`js\nconst answer = 42;\n\`\`\`\n`);
    }
    await build(fixture);
    const expected = ['Newest post', 'Newer post', 'Middle post', 'Oldest post'];
    for (const [file, titles] of [['index.html', []], ['blog/index.html', expected]]) {
      const $ = load(await readFile(path.join(dist, file), 'utf8'));
      assert.deepEqual($('.post-list h3').toArray().map((el) => $(el).text().replace('↗', '')), titles);
    }
    const post = load(await readFile(path.join(dist, 'blog/newest/index.html'), 'utf8'));
    assert.equal(post('.prose h2').text(), 'A heading');
    assert.equal(post('.prose strong').text(), 'Markdown');
    assert.ok(post('.prose pre code').text().includes('const answer = 42;'));
    assert.equal(post('link[rel="canonical"]').attr('href'), origin + base + 'blog/newest/');
    assert.equal(post('time').text(), 'Nov 4, 2025');
    assert.equal(await exists(path.join(dist, 'blog/secret')), false);
    const rssText = await readFile(path.join(dist, 'rss.xml'), 'utf8');
    const rss = load(rssText, { xml: true });
    assert.deepEqual(rss('item > title').toArray().map((el) => rss(el).text()), expected);
    assert.equal(rss('item > link').first().text(), origin + base + 'blog/newest/');
    assert.equal(rssText.includes('Unpublished draft sentinel'), false);
    for (const filename of await htmlFiles(dist)) {
      assert.equal((await readFile(filename, 'utf8')).includes('Unpublished draft sentinel'), false);
    }
    await checkLocalLinks(dist);
  });
});
