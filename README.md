<p align="center">
  <img src="assets/logo.svg" alt="VibeX" width="96">
</p>

# VibeX

<a href="https://addons.mozilla.org/addon/vibex-twitter/"><img src="assets/badges/firefox-addons.svg" alt="Get the add-on for Firefox" height="58"></a> <a href="https://chromewebstore.google.com/detail/vibex/kejejbjobidanhcljkalddfmmogaaacl"><img src="assets/badges/chrome-web-store.png" alt="Available in the Chrome Web Store" height="58"></a> <a href="https://greasyfork.org/scripts/602645-vibex"><img src="assets/badges/greasy-fork.svg" alt="Available on Greasy Fork" height="58"></a>

A client mod for X (Twitter) web, in the spirit of Vencord. One source tree builds a userscript and extensions for Chrome and Firefox.

After installing, open **Settings → VibeX** on x.com or click the extension's toolbar button. Install one target only: if two load, the second stays off.

## Plugins

| Plugin | What it does |
|---|---|
| Settings | Adds the VibeX section to X's settings. |
| CleanSidebar | Hides sidebar and More menu items, or replaces More with a Settings tab. |
| SponsorBegone | Removes promoted posts, accounts, trends and video pre-roll ads. Blocks telemetry. |
| OldTwitterBranding | Bird logo and favicon, classic `#1DA1F2` blue, Tweet / Retweet / Twitter wording. |
| NoGrok | Removes Grok and Grok Imagine from the UI, hides posts by or mentioning @grok, blocks X's background Grok requests, and turns on "Block modifications by Grok" for your media by default. |
| Experiments | Lists X's feature switches (server default and your account's value) and overrides them. Some overrides need a reload. |
| NoUpsells | Hides Premium and Verified upsells, promo banners, paywalls and "Boost" nudges. Paid features are untouched. |
| MediaDownloader | Downloads photos, videos and GIFs in original quality from the Share menu, a hover button on each item, and the video player's settings menu. GIFs are saved as real `.gif` files. Respects creators who disabled downloads. |
| BetterBlockedWords | Hides posts containing your muted words or your own phrases and regexes, and can block their authors. Blocks at most one account every 3 s and 50 per page load, never accounts you follow. |
| TwitterFixes | Smoother scrolling, and caps profile fields that X lets grow to break the page. Each fix can be turned off. |
| BypassAgeVerification | Shows age-restricted media behind X's usual "Show" cover instead of the verification prompt. Nothing is sent to X. |
| Themes | Applies a theme and your own CSS. Built in: **Twitter 2014**. New app only. |
| ConsoleShortcuts | Adds a `vx` object to DevTools. |
| FeatureSwitchesAPI | Core. Shared hook for plugins that override feature switches. |

Every plugin works on both of X's apps: the legacy webpack app and the new app (x-web). See [How it hooks X](#how-it-hooks-x).

### Twitter 2014 theme

Recreates Twitter's web page from October 2014, taken from its archived stylesheets: the 46px top bar, the three-column 1190px layout with a profile card, 2014-style tweets and profile headers, square avatars, and the gold Favorite star. It follows X's light or dark setting and uses Twitter's later night-mode palette for dark. The layout needs a window at least 1220px wide; narrower windows get only the colours and tweets. Pair it with OldTwitterBranding for the bird and the Tweet wording.

## Build

```bash
npm install
npm run build                       # all targets
npm run build -- --target=chrome    # userscript, chrome, firefox; comma-separated
npm run watch                       # unminified rebuilds
npm run typecheck
```

Extension builds minify JavaScript (esbuild) and CSS (Lightning CSS). The userscript stays unminified because Greasy Fork rejects minified code.

| Target | Output | Install |
|---|---|---|
| Userscript | `dist/vibex.user.js` | Tampermonkey or Violentmonkey. It must run at `document-start`. |
| Chrome 111+ | `dist/chrome/`, `dist/vibex-chrome.zip` | `chrome://extensions` → Developer mode → **Load unpacked** → `dist/chrome` |
| Firefox 128+ | `dist/firefox/`, `dist/vibex-firefox.zip` | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → `dist/firefox/manifest.json`. Lasts until restart; permanent installs need [signing](#firefox). |

### What the extension adds over the userscript

- **Guaranteed early start.** It runs as a `document_start` content script in the page's own JS world. A userscript manager can start late, which leaves every webpack patch unapplied.
- **Network-level blocking.** `declarativeNetRequest` rulesets (`src/extension/rules/`) also catch requests the in-page interceptors can't see: workers, the service worker, pixels. They apply only to X's requests.
- **Toolbar button** that opens the settings.

The page talks to the extension through `src/extension/bridge.ts`, which forwards to `background.ts`.

## Releasing

All upload scripts read credentials from environment variables or a gitignored `.env`. Environment variables take precedence.

### Firefox

```bash
npm run sign:firefox                        # unlisted: signed .xpi saved to dist/vibex-firefox.xpi
npm run sign:firefox -- --channel listed    # submit to the public AMO store for review
```

Create an API key at <https://addons.mozilla.org/developers/addon/api/key/>:

```bash
AMO_JWT_ISSUER=user:xxxxxx:xxx
AMO_JWT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

For `listed`, the script also uploads the committed source (`git archive HEAD`) for reviewers, so commit before submitting; it warns if the tree is dirty. Options:

- `--source <zip>` uploads another archive; `--no-source` skips it.
- `--license <slug>` and `--category <slug>` (1–3) override the defaults (`package.json` license; `social-communication`, `appearance`).
- `--amo-metadata <json>` replaces all metadata.

The add-on id `vibex@jakeayy.ch` (set in `build.mjs`) must stay stable.

### Chrome

```bash
npm run publish:chrome                 # upload as a draft
npm run publish:chrome -- --publish    # upload and submit for review
```

The manifest version must be higher than the store's. One-time setup:

1. Create the item in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/) and fill in its **Store listing** and **Privacy** tabs. The API can't do either.
2. In the [Google Cloud Console](https://console.developers.google.com), enable the **Chrome Web Store API** and create an OAuth client of type **Web application** with `https://developers.google.com/oauthplayground` as a redirect URI.
3. Get a refresh token for `https://www.googleapis.com/auth/chromewebstore`, for example in the [OAuth Playground](https://developers.google.com/oauthplayground).

```bash
CHROME_CLIENT_ID=xxxxxxxxxxxx.apps.googleusercontent.com
CHROME_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
CHROME_REFRESH_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxx
CHROME_PUBLISHER_ID=xxxxxxxxxxxxxxxxxxxxxxxx           # Dashboard → Publisher → Settings
CHROME_EXTENSION_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx   # from the item's URL
```

### Both stores

```bash
npm run release                                              # patch bump, Firefox unlisted, Chrome draft
npm run release -- --bump minor
npm run release -- --firefox listed --chrome submit --push   # full public release
npm run release -- --dry-run
```

The bump is an `npm version` commit and tag, so the working tree must be clean. `--push` pushes them only if both stores succeed. Other flags: `--version <x.y.z>`, `--no-bump`, `--no-firefox`, `--no-chrome`. If one store fails, retry it with its own script to avoid a second bump.

### Nightly builds

Pushes to `main` that touch sources, assets, build config or dependencies build every target and replace the `nightly` prerelease, on GitHub (`.github/workflows/nightly.yml`) and Forgejo (`.forgejo/workflows/nightly.yml`). Nightly versions append the run number (`0.1.2.57`) so userscript managers update, and the next release still sorts above them. The userscript's update URL points at the GitHub nightly.

On Forgejo, the workflow uses the run's automatic token. If it can't manage releases on your instance, add a `NIGHTLY_TOKEN` secret with write access.

## How it hooks X

X serves two apps, and VibeX hooks both.

- **Legacy app (webpack).** VibeX creates `window.webpackChunk_twitter_responsive_web` first and wraps `push`, so every module passes through the patcher. Patched modules are compiled in an inline `<script>` with the page's CSP nonce, because x.com's CSP blocks `eval`.
- **New app, x-web** (TanStack Router, Relay, ES modules). Modules can't be patched, so VibeX hooks React element creation, the router, the Relay store and feature switches (`src/xweb/`). It changes nothing until React has hydrated the page; earlier changes cause a hydration error. API calls go through X's own client. VibeX never signs or forges requests.
- **React** is not bundled. `.tsx` compiles against `@vibex/react/jsx-runtime`, which forwards to X's React 19. Import hooks from `@vibex/react`, never `react`.
- **Settings pages** are real routes in X's router (`/settings/vibex`, `/about`, `/plugins`, `/plugins/:name`), built from X's own components and searchable in X's settings. A hard reload of `/settings/vibex` gets the legacy app.

## Layout

```
src/
  index.ts        bootstrap: register plugins → install hooks → start plugins
  api.ts          window.VibeX
  webpack/        chunk hook, patcher, module finders, React shim, X's UI components
  xweb/           hooks for the new app: router, Relay, timelines, switches, i18n, API client
  plugins/        built-in plugins; register new ones in index.ts
  themes/         built-in themes; register new ones in index.ts
  core/           shared hooks (feature switch resolvers, extension bridge)
  extension/      extension-only: bridge, background script, network rulesets
  utils/          CSS, storage, logger, network interceptors, MP4 → GIF
```

## Writing a plugin

```ts
import { css } from "../utils/css";
import { definePlugin } from "./types";

export default definePlugin({
    name: "MyPlugin",
    description: "What it does.",
    authors: ["you"],
    settings: {
        loud: { type: "boolean", description: "Be loud", default: false },
    },
    css: css`/* applied while enabled */`,
    start({ settings, logger, addStyle, onStop }) {
        logger.info("started, loud =", settings.loud);
        const id = setInterval(() => {}, 1000);
        onStop(() => clearInterval(id));
    },
    onRouteChange(path) {},
});
```

Add it to `src/plugins/index.ts`.

- **Lifecycle.** `start` and `stop` run live on toggle. A setting change restarts the plugin, unless the setting has `restartNeeded: true`. `startEarly: true` starts it at document-start, before X's bundles and before the DOM exists.
- **Settings.** Types: `boolean`, `string`, `number`, `select`, `custom` (a React component receiving `{ value, set }`). Optional `section` groups a setting under a heading; `disabled(settings)` greys it out. `settingsPanel` adds your own component above the settings.
- **Styles.** Use `css` tagged templates for `css:` and `addStyle()`. They are minified in extension builds, except templates with interpolations inside quoted CSS strings.
- **Network.** `addInterceptor()` (`utils/network`) rewrites or blocks XHR, `fetch` and `sendBeacon` requests; blocked requests complete as an empty 200. `addResponseObserver()` reads responses before X does. `networkRules: { <id>: settings => boolean }` enables `src/extension/rules/<id>.json` in extension builds; keep an in-page interceptor too, for the userscript.

### Webpack patches

```ts
patches: [{
    find: 'testID:"helpCenterLink"',             // string that identifies the module
    replacement: {
        match: /link:"\/settings\/about"/,          // string or RegExp (/g for every hit)
        replace: '$&,onClick:$self.handleClick',    // $self = this plugin
    },
}],
handleClick() { /* ... */ },
```

Patches apply at page load, so toggling a patched plugin asks for a reload. Patched code can still read settings live through `$self`. Unmatched patches are listed on the About page. Match minified names with `[\w$]+`; they change on every X deploy.

## Writing a theme

Themes work on x-web only. They override X's CSS variables: colours (`--x-bg-primary`, `--x-fg-primary`, `--x-fg-brand`, `--x-border-normal`, `--x-btn-primary`, …), font (`--x-font-brand`), text size (`--x-root-font-size`, `--x-font-scale`) and radius (`--x-radius-m`).

```ts
import { css } from "../utils/css";
import { defineTheme } from "./types";

export default defineTheme({
    id: "my-theme",                 // stored in settings; keep it stable
    name: "My theme",
    description: "Shown in the theme picker.",
    authors: ["you"],
    colorScheme: "light",           // optional: force X's light or dark mode
    swatches: ["#fff", "#e0245e"],  // up to 4 colours for the picker
    css: css`
        :root, :root[data-theme], [data-theme] {
            --x-fg-brand: #e0245e !important;
        }
    `,
    start() { /* optional; return a cleanup */ },
});
```

Add it to `src/themes/index.ts`.

- Override variables on `:root, :root[data-theme], [data-theme]` with `!important`. X sets them with more specific selectors, and menus and dialogs carry their own `data-theme`.
- Light themes should set `colorScheme: "light"`, or users in dark mode get X's dark hover colours.
- With `corner-shape` support, X sets `--x-radius-m` on each `.rounded-*` element. Override it there too (see `classic2014/colors.ts`).
- X's chat lives in a shadow root. Theme CSS is added there as well, but only `[data-theme]` rules with `!important` reach its tokens.
- In `start()`, wait for `afterHydration()` before adding elements, keep them outside React's tree, and remove them in the cleanup. Themes switch live.
- Icons are `<path>`s, so CSS `d: path("…")` can redraw them. Twitter 2014 turns the heart into a star this way.

Custom CSS from the Themes page applies after the theme, and also without one.

## Console helpers

With **ConsoleShortcuts** enabled, DevTools has `vx.findByProps(...)`, `vx.findByCode(...)`, `vx.searchModules("…")`, `vx.source(id)` and, on the new app, `vx.xweb` (router, app context, Relay store, `readRecord`, `findExport`).
