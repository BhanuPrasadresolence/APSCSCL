# Publishing the static site

The app is a static website: HTML, CSS, JavaScript and JSON files. It needs no application server,
database, API or sign-in. It must be served over HTTP(S); opening `index.html` from disk does not work.

**Anyone with the URL can see everything in it.** It contains only simulated data. Do not add real or
confidential data to `public/`.

## Build

```powershell
npm install
npm run build
```

The site is in `dist/` (`index.html`, `assets/`, `data/`). All paths are relative, so it works at a domain
root or in a subfolder. Screen addresses use a `#` (for example `…/#/seasonal`), so refreshing and sharing a
link to any screen works without server rewrite rules.

## GitHub Pages (set up for this repository)

1. On GitHub open the repository, then **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main`. The workflow `.github/workflows/deploy-pages.yml` tests, builds and publishes.
   It can also be run by hand from the **Actions** tab.
3. The address is `https://bhanuprasadresolence.github.io/APSCSCL/`
   (shown on the workflow run when it finishes).

**Every later push to `main` republishes the site.** To publish only by hand, remove the `push:` trigger.

## Other hosts

Upload the contents of `dist/`. No configuration is needed.

- **Netlify:** drag the `dist` folder onto https://app.netlify.com/drop.
- **Azure Static Web Apps:** app location `/`, output location `dist`.

## Changing the demo data

Edit `scripts/generate-seed.mjs`, run `npm run seed` (rewrites `public/data/`), then `npm run build`.

## What stays in the visitor's browser

Assessment entries, movement plans, approvals, report history and chats are kept in that browser only.
Visitors do not see each other's entries.
