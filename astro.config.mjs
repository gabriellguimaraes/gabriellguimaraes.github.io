import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://gabriellguimaraes.github.io',
  base: '/gabrjel.github.io',
  output: 'static',
  trailingSlash: 'always',
  markdown: {
    shikiConfig: { theme: 'github-light' },
  },
});
