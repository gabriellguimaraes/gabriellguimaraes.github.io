# Gabriel's professional website

The homepage is a CV draft for academic and industry audiences. It uses
clearly marked placeholders, responsive section navigation, and a print layout.
The personal website is live at **https://gabrjjel.github.io/**.

## Edit the CV draft

All CV content is in `src/cv.config.ts`: introduction, affiliation, research
focus, selected work, experience, education, publications, skills, and contact
links. Replace bracketed text with verified details. Keep `draft: true` while
working: it shows a draft label and sets `noindex, nofollow` on the homepage.
This is an indexing hint, not access control; do not publish private material.

Add a PDF under `public/` and set `pdf` to its relative filename (e.g. `cv.pdf`)
to show Download CV. Set `email` to enable the contact link. Empty PDF and email
fields display honest placeholder text instead of broken links. Print this page
opens the browser's print dialog; no generated PDF is presented as a finished CV.

The new homepage uses `src/layouts/CvLayout.astro` and `src/styles/cv.css`.
It does not load the personal site's analytics or guestbook. The existing blog,
guestbook, and project routes remain available during the transition, with their
source and prior local edits preserved. Their browser tests open the project
routes directly because the CV homepage no longer lists the personal apps.

Run `npm run dev` and open `http://localhost:4321/` to review the draft. Before
finalizing the CV, replace placeholders, add the CV PDF/contact details, set `draft: false`,
and decide which legacy routes should redirect to the personal site. Nothing
in this draft requires changing the personal website.

## Existing site and publishing reference

A minimal Astro blog and portfolio for **Gabriel — Physicist**, featuring Pixelator,
a browser-based image and video editor. Contact links and published posts start empty.

Target address: **https://gabriellguimaraes.github.io/**

## Local setup

Install the Node.js version in `.nvmrc` (Node 24). If you use nvm:

```sh
nvm install
nvm use
npm ci
npm run dev
```

Open the URL printed by Astro, normally
`http://localhost:4321/`.
For WSL, install Node inside WSL instead of mixing Windows npm with Linux Node.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development with live reload |
| `npm run check` | Check TypeScript and Astro templates |
| `npm run build` | Build the static website into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Build isolated fixtures and verify publishing and local links |
| `npm run test:browser` | Test Pixelator in Chromium against the production build |

## Edit your profile and projects

Edit `src/site.config.ts` to change your name, role, page description, optional bio,
public contact links, and projects. Empty bio and contact fields stay hidden.

For example, add a real project to the `projects` array:

```ts
export const projects: Project[] = [
  {
    title: 'Your project title',
    description: 'A short description of your work.',
    url: 'https://example.com/your-project',
  },
];
```

Contact links go in `profile.links` as `{ label: 'Email', url: 'mailto:you@example.com' }`
or `{ label: 'GitHub', url: 'https://github.com/your-username' }`.
Use your actual addresses; these examples are not published by default.
Local project or profile links are relative to the website root, such as `blog/my-post/`.

## Write a post

Create a Markdown file such as `src/content/blog/my-post.md`:

```md
---
title: 'My post title'
description: 'A short summary for the index, search engines, and RSS.'
pubDate: 2026-11-10
draft: true
---

Write your post here in **Markdown**.
```

- Use a descriptive, lowercase, hyphenated filename. It becomes the post URL:
  `/blog/my-post/`.
- Set `draft: false` (or omit `draft`) when ready to publish. Drafts are excluded
  from **all routes, listings, and RSS**, including local development.
- Preview a draft by setting it to `false` locally; restore `true` before committing
  if it is not ready. GitHub can still expose draft source in a public repository.
- Dates use `YYYY-MM-DD` and display in UTC, avoiding off-by-one-day timezone shifts.
  Published posts are ordered newest first. A future date does not schedule publication.
- Use `##` for article sections; the post title already supplies the page's `h1`.
- The provided `example-draft.md` is only a template; replace or delete it freely.
- Missing or invalid required fields cause a check/build failure rather than silently
  publishing incomplete metadata.

For post images, put assets in `src/assets/` and reference them with a relative
Markdown path, such as `![Description](../../assets/figure.png)`.
Links between posts can be relative (`../another-post/`). Absolute internal URLs
start at `/`, such as `/blog/my-post/`. Template links use `src/lib/urls.ts` to
respect the configured deployment path. The RSS feed is available at `/rss.xml`.

## Publish on GitHub Pages

1. Commit and push the source, **including `package-lock.json`**, to `main`.
2. In this repository's **Settings → Pages → Build and deployment**, choose
   **GitHub Actions** as the source.
3. Open **Actions → Check and deploy website**. The first push runs it automatically;
   if Pages was enabled afterward, use **Run workflow** to run it again.
4. After the deployment succeeds, open the URL shown by the `github-pages` environment.

The workflow installs locked dependencies, checks the site, builds it, tests
isolated empty/published/draft fixtures, and uploads only `dist/`. Pull requests run
the same checks without deploying. Subsequent pushes to `main` publish automatically.
No personal token is required by the workflow. Repository access to GitHub Pages
depends on the repository's visibility and account settings.

For the current `gabriellguimaraes.github.io` repository, `astro.config.mjs` resolves to:

```js
site: 'https://gabriellguimaraes.github.io',
base: '/',
```

This repository matches the owner's `<username>.github.io` name, so the website
publishes at the domain root. The old homepage, blog index, and Pixelator addresses
under `/gabrjel.github.io/` redirect to their new locations.
During deployment, the configuration reads GitHub's `GITHUB_REPOSITORY` variable
to select the correct domain and path automatically. Other repository names use
`/<repository>/`; local development defaults to the current personal-site address.
See [Astro's GitHub Pages guide](https://docs.astro.build/en/guides/deploy/github/).
The integration and browser tests read the same configuration, and deployment
tests cover both root and project-site naming. A future custom domain would need
an explicit `site`/`base` override. GitHub Pages serves `404.html` for missing pages.

## Verification

```sh
npm run check
npm run build
npm test
npm run preview
```

Tests use disposable copies under `.cache/`, leaving your real content and `dist/`
untouched. They verify empty collections, newest-first blog sorting,
CV draft structure, draft exclusion (including direct routes), nested post URLs,
Markdown rendering, canonical URLs, RSS, and internal links/assets/anchors.

For visual checks, inspect the homepage, blog index, a published post, and
`/404.html` at mobile and desktop widths. Tab through the skip
link and navigation; check visible focus and horizontal overflow. Drafts remain
unpublished, so use a temporary local published post to inspect article styling.

The site uses system fonts and no analytics or external services. Pixelator loads
client-side JavaScript only on its project page; the other pages remain static.
Site colors and layout are in `src/styles/global.css`.

## Pixelator

Open the retained legacy route `/projects/pixelator/`.
Drop one image or short video into the editor, or use **Choose file**. Adjust pixel
size, palette size, grain, and dithering; compare with **Show original**, then download.
All files and processing stay in the browser. Nothing is uploaded or stored by the site.

- Images: PNG, JPEG, and WebP input; PNG output with transparency, capped at a
  4096-pixel longest edge. Output dimensions appear beneath the preview.
- Videos: MP4 and WebM input when the browser can decode them, up to 60 seconds.
  Output fits 1280 × 720 (landscape) or 720 × 1280 (portrait), without upscaling.
  The five-frame source palette stays fixed across the clip.
- Video output uses the browser's supported recorder: WebM first, otherwise MP4.
  The download button shows the actual format. Audio is retained unless **Mute**
  is selected. A PNG frame download is also available.
- Export starts at the beginning and runs approximately in real time. Keep the
  tab visible. **Cancel**, hidden tabs, and recording failures restore the editor
  without discarding its file or controls. Recording is best-effort in real time;
  busy devices may drop video frames.
- Browsers without video recording can still preview and download PNG frames.
  Unsupported codecs and unreadable files produce a message and keep the previous file.

The page is `src/pages/projects/pixelator.astro`; media loading, rendering, editor
state, and export code live in `src/lib/pixelator/`. Scoped tool styles are in
`src/styles/pixelator.css`. No server, camera, microphone, or account is required.

### Browser verification

After `npm ci`, install the test browser once:

```sh
npx playwright install --with-deps chromium
npm run build
npm run test:browser
```

Browser tests synthesize an image and a short video with audio, then check file
selection, dropping, effects, transparency, original comparison, reset, keyboard
controls, PNG/video downloads, audible exported audio, mute, cancellation,
hidden-tab cancellation, duration limits, and recording-unavailable fallback.
They also run accessibility checks and capture desktop/mobile screenshots under
`.cache/pixelator-browser/`. They start and stop their own local server and do not
require third-party sample media. `npm test` includes the pure processing tests
alongside the existing site publishing tests.

## Visitor count

GoatCounter tracks production visits using `https://gabrijel.goatcounter.com`.
Its address is editable in `src/site.config.ts`. Tracking only loads on the
configured production hostname, so development and local previews are excluded.

In GoatCounter's site settings, enable **Allow adding visitor counts on your
website** to display total page views in the footer. Totals may be cached for up
to four hours. The counter stays hidden if public counts are disabled, the
service is blocked, or the request fails. No dashboard credentials are embedded.

## Guestbook

`/guestbook/` embeds HTML Comment Box using the account's supplied public embed
identifier. Messages are stored by that service, not in this repository. The
widget loads only on the production hostname so local testing cannot post to
the live guestbook. Its thread uses the canonical guestbook URL, ignoring query
parameters and fragments.

In your HTML Comment Box dashboard, enable approval before publication and
manage pending messages there. Creating an account or installing the embed
does not enable that setting automatically. The embed retains the supplied
widget options; configure posting requirements and spam controls in the service.

## Cell Duel

Open the retained legacy route `/projects/cell-duel/`. Place 12 blue
cells around the visible red formation, then press **Start**. Blue circles and
red squares follow competitive Game-of-Life rules: two or three neighbors keep
a cell alive; exactly three neighbors create a cell of their majority color.
Updates are simultaneous, survivors retain their color, and edges do not wrap.
The larger population after 40 generations wins. Equal populations or total
extinction produce a draw.

Use **Pause**, **Step**, and **Speed** to inspect the simulation. **Retry** restores
your starting placement for editing; **New formation** creates a new opponent.
The game pauses when its tab is hidden. The board supports arrow-key navigation
and Enter/Space placement. All gameplay is local, with no saved progress.

Opponents contain 12 cells in the central 8 × 8 area of a 12 × 12 board. Candidates
must change in their first generation and retain 6–24 red cells after eight
isolated generations. After 200 rejected candidates, generation uses a tested
fallback. Difficulty varies; these checks do not guarantee every board is winnable.

The pure rules and state live in `src/lib/cell-duel/game.ts`; DOM controls and
scheduling live in `src/lib/cell-duel/editor.ts`. `npm test` includes rule,
generator, lifecycle, and outcome tests. After building, run
`npm run test:browser:cell-duel` for gameplay, keyboard, responsive, and
accessibility checks. `npm run test:browser` runs both project browser suites.
Screenshots are saved under `.cache/cell-duel-browser/`.
