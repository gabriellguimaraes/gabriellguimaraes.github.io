import { defineConfig } from 'astro/config';

// GitHub supplies the current repository name during deployment. User sites
// publish at /; other repositories publish beneath /<repository>/.
const [owner, repository] = (process.env.GITHUB_REPOSITORY
  || 'gabriellguimaraes/gabriellguimaraes.github.io').split('/');
const isUserSite = repository.toLowerCase() === `${owner.toLowerCase()}.github.io`;

export default defineConfig({
  site: `https://${owner}.github.io`,
  base: isUserSite ? '/' : `/${repository}`,
  redirects: isUserSite ? {
    '/gabrjel.github.io/': '/',
    '/gabrjel.github.io/blog/': '/blog/',
    '/gabrjel.github.io/projects/pixelator/': '/projects/pixelator/',
  } : {},
  output: 'static',
  trailingSlash: 'always',
  markdown: {
    shikiConfig: { theme: 'github-light' },
  },
});
