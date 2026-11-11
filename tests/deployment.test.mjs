import assert from 'node:assert/strict';
import test from 'node:test';

test('GitHub Pages URLs follow the deployed repository name', async () => {
  const previous = process.env.GITHUB_REPOSITORY;
  try {
    for (const [repository, expected] of [
      ['gabriellguimaraes/gabriellguimaraes.github.io', { site: 'https://gabriellguimaraes.github.io', base: '/' }],
      ['gabriellguimaraes/gabrjel.github.io', { site: 'https://gabriellguimaraes.github.io', base: '/gabrjel.github.io' }],
      ['another-owner/portfolio', { site: 'https://another-owner.github.io', base: '/portfolio' }],
    ]) {
      process.env.GITHUB_REPOSITORY = repository;
      const { default: config } = await import(`../astro.config.mjs?repository=${encodeURIComponent(repository)}`);
      assert.deepEqual({ site: config.site, base: config.base }, expected, repository);
    }
  } finally {
    if (previous === undefined) delete process.env.GITHUB_REPOSITORY;
    else process.env.GITHUB_REPOSITORY = previous;
  }
});
