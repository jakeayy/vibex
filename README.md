<p align="center">
  <img src="assets/logo.svg" alt="VibeX" width="96">
</p>

# VibeX

<a href="https://addons.mozilla.org/addon/vibex-twitter/"><img src="assets/badges/firefox-addons.svg" alt="Get the add-on for Firefox" height="58"></a> <a href="https://chromewebstore.google.com/detail/vibex/kejejbjobidanhcljkalddfmmogaaacl"><img src="assets/badges/chrome-web-store.png" alt="Available in the Chrome Web Store" height="58"></a> <a href="https://greasyfork.org/scripts/602645-vibex"><img src="assets/badges/greasy-fork.svg" alt="Available on Greasy Fork" height="58"></a>

A client mod for X (Twitter) web, in the spirit of Vencord. It ships as a userscript and as a browser extension for Chrome and Firefox, all built from the same source.

## Build & install

```bash
npm install
npm run build      # all targets; extensions minified (CSS included), userscript not
npm run build -- --target=chrome   # or userscript / firefox, comma-separated
npm run watch      # unminified rebuilds while developing
npm run typecheck
```

The extension builds minify JavaScript with esbuild and every `css` template with [Lightning CSS](https://lightningcss.dev/). The userscript is left unminified, since Greasy Fork rejects minified code.

| Target | Output | Install |
|---|---|---|
| Userscript | `dist/vibex.user.js` | Tampermonkey or Violentmonkey. It must run at `document-start` (the header asks for this) so the webpack hook goes in before X's bundles execute. |
| Chrome / Chromium (111+) | `dist/chrome/`, `dist/vibex-chrome.zip` | `chrome://extensions` → Developer mode → **Load unpacked** → `dist/chrome`. The zip is for the Chrome Web Store. |
| Firefox (128+) | `dist/firefox/`, `dist/vibex-firefox.zip` | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → `dist/firefox/manifest.json` (until restart). Permanent installs need the extension signed by Mozilla — see [Signing for Firefox](#signing-for-firefox). |

Then open **Settings → VibeX** on x.com (or click the extension's toolbar button). Install one target only: if two load, the second one notices and stays off.

### Signing for Firefox

Release Firefox only installs extensions signed by Mozilla. `npm run sign:firefox` rebuilds the Firefox target and uploads it to [addons.mozilla.org](https://addons.mozilla.org) (AMO) through [`web-ext`](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign) (`scripts/sign-firefox.mjs`).

First create an API key + secret at https://addons.mozilla.org/developers/addon/api/key/ and provide them as environment variables, or in a `.env` file in the project root (gitignored; real environment variables take precedence over it):

```bash
# .env
AMO_JWT_ISSUER=user:xxxxxx:xxx
AMO_JWT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

```bash
npm run sign:firefox                        # unlisted (default)
npm run sign:firefox -- --channel listed    # public AMO store
```

- **`--channel unlisted`** (default) — self-distribution. AMO signs the add-on without listing it and the signed file is downloaded to `dist/vibex-firefox.xpi`. Host it yourself (e.g. on the nightly release); users install the `.xpi` directly and it stays installed.
- **`--channel listed`** — submit to the public AMO store for human review. Mozilla hosts and distributes the add-on, so no signed file is returned here. Because the build is bundled and minified, the script also uploads the source for the reviewers: an archive of the committed source (`git archive HEAD` → `dist/vibex-source.zip`). Commit and ideally tag before submitting so the source matches the signed build — the script warns if the working tree is dirty. Override the archive with `--source <zip>`, or skip it with `--no-source` to attach it through the AMO web UI instead. A license and category slugs are sent too — the `package.json` license as an SPDX slug, and a default category set (`social-communication`, `appearance`). Override with `--license <slug>` and `--category <slug>` (repeatable, 1-3 total), or supply a full `--amo-metadata <json>` file. The rest of the listing (name, description, screenshots) is completed on AMO.

The add-on id is `browser_specific_settings.gecko.id` (`vibex@jakeayy.ch`, set in `build.mjs`); it must stay stable and be unique on AMO for a listed add-on. Signing is a manual step; the nightly workflow still ships the unsigned `dist/vibex-firefox.zip` for temporary install.

### Publishing for Chrome

`npm run publish:chrome` rebuilds the Chrome target and uploads `dist/vibex-chrome.zip` to the Chrome Web Store through its [API v2](https://developer.chrome.com/docs/webstore/using-api) (`scripts/publish-chrome.mjs`).

```bash
npm run publish:chrome                 # upload the new version as a draft
npm run publish:chrome -- --publish    # upload and submit it for review
```

Without `--publish` it only uploads a draft you can inspect in the dashboard; with `--publish` it also submits for review (it goes live, with the item's current visibility, once Chrome approves it). The manifest version must be higher than the store's current one.

One-time setup:

1. Create the extension once in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/) (by uploading a zip there) and complete its **Store listing** and **Privacy** tabs — the API can't create a brand-new item or fill the listing.
2. In the [Google Cloud Console](https://console.developers.google.com), create a project, enable the **Chrome Web Store API**, configure the OAuth consent screen, and create an OAuth client of type **Web application** (add `https://developers.google.com/oauthplayground` as a redirect URI).
3. Get a **refresh token** for the scope `https://www.googleapis.com/auth/chromewebstore` (e.g. via the [OAuth Playground](https://developers.google.com/oauthplayground), using your own client id/secret).

Then provide the credentials as environment variables or in `.env` (gitignored):

```bash
# .env
CHROME_CLIENT_ID=xxxxxxxxxxxx.apps.googleusercontent.com
CHROME_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
CHROME_REFRESH_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxx
CHROME_PUBLISHER_ID=xxxxxxxxxxxxxxxxxxxxxxxx   # Dashboard → Publisher → Settings
CHROME_EXTENSION_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx   # the item's id from its URL
```

Publishing is a manual step; the nightly workflow still ships the unsigned `dist/vibex-chrome.zip` for load-unpacked install.

### Releasing both at once

`npm run release` bumps the version, builds, and ships to both stores via the scripts above (`scripts/release.mjs`). Defaults are conservative — Firefox **unlisted**, Chrome **draft** — and you escalate explicitly:

```bash
npm run release                                   # patch bump; FF unlisted + Chrome draft
npm run release -- --bump minor                   # minor bump instead
npm run release -- --firefox listed --chrome submit --push   # full public release + push
npm run release -- --dry-run                       # print the steps without running them
```

`npm version` makes the bump a commit and tag (so it needs a clean working tree); `--push` pushes the commit and tag after a fully successful release. Other flags: `--version <x.y.z>`, `--no-bump`, `--no-firefox`, `--no-chrome`. If one store fails the other still runs; since the version is already bumped, retry the failed one with its own script (no second bump).

### Nightly builds

`.github/workflows/nightly.yml` (GitHub) and `.forgejo/workflows/nightly.yml` (Forgejo) build every target on each push to `main` that touches the build (sources, assets, build config, dependencies — not docs) and on demand. Each then replaces the `nightly` prerelease: the old release and its tag are deleted, and a new one is created on the built commit with `vibex.user.js`, `vibex-chrome.zip` and `vibex-firefox.zip` attached (GitHub via `gh`, Forgejo via `scripts/nightly-release.mjs`). The userscript's `@updateURL`/`@downloadURL` point at `vibex.user.js` on the GitHub nightly. Nightlies append the run number to the version (`0.1.2` → `0.1.2.57`, via `VIBEX_BUILD`) so userscript managers pick each one up as an update; the next release (`0.1.3`) still sorts above them. The Forgejo workflow uses the automatic token Forgejo gives every run (`secrets.FORGEJO_TOKEN`). If that can't manage releases on your Forgejo instance, add a repository secret `NIGHTLY_TOKEN` with write access to the repository.

### What the extension adds

The page code is the same in every target; the extension builds add what a userscript can't do:

- **Guaranteed early start.** VibeX is a `document_start` content script in the page's own JS world (`"world": "MAIN"`), which the browser runs before any page script. A userscript manager usually manages this too, but not always, and a late start leaves every webpack patch unapplied.
- **Network-level blocking.** Plugins declare `declarativeNetRequest` rulesets (`src/extension/rules/`) that follow their settings: SponsorBegone's tracking block (`telemetry`) and NoGrok's request block (`grok`). The in-page interceptors still answer X's own calls; the rulesets also catch what they can't see (workers, the service worker, pixels). Rules apply only to requests X makes, so grok.com in its own tab is untouched. Enabled rulesets persist, so they apply from X's first request on the next visit.
- **Toolbar button** that opens VibeX's settings.

The page (no extension APIs) talks to the extension through `src/extension/bridge.ts`, an isolated-world content script, which forwards to the background script (`background.ts`; a service worker in Chrome, an event page in Firefox). The About page shows which target is running.

## Layout

```
src/
  index.ts            bootstrap: register plugins → hook webpack and x-web → start plugins
  api.ts              window.VibeX
  webpack/
    index.ts          chunk hook, source patcher, module finders
    react/            JSX runtime + hooks forwarding to X's own React
    common.ts         X's router and settings UI components (SettingsScreen, Pivot, BooleanItem, …)
  xweb/               hooks for X's new app (x-web), which has no webpack
    index.ts          React element hook, router, app context, hydration timing
    relay.ts          GraphQL payload handlers and Relay store access
    timeline.ts       reading posts and filtering timelines in GraphQL data
    switches.ts       feature switch values, applied after hydration
    i18n.ts           text rewrites through X's i18n formatter
    routes.ts         VibeX's settings routes
    modules.ts        finding functions in X's loaded ES modules
    api.ts            REST requests through X's own API client
  plugins/
    types.ts          definePlugin + plugin/setting types
    manager.ts        enable/disable, settings, lifecycle
    hooks.ts          React hooks (useSettingsVersion)
    index.ts          list of built-in plugins (add yours here)
    settings/         the VibeX settings section (itself a plugin)
    cleanSidebar.tsx  hide sidebar / More menu items (patches + React settings UI)
    sponsorBegone.ts  remove ads, block telemetry (patch + network interceptor)
    oldTwitterBranding.ts bird logo, classic blue, Tweet/Retweet wording (patches)
    noGrok.ts         remove Grok UI, block Grok edits of your media by default
    experiments.tsx   browse / override feature switches
    noUpsells.ts      hide Premium upsells via switches
    mediaDownloader.ts download buttons: Share menu, per-media hover, video player menu
    featureSwitchesAPI.ts core switch hook (required)
    bypassAgeVerification.ts age-restricted media as ordinary sensitive media
    themes.tsx        applies the selected theme and custom CSS (x-web only), theme picker
  themes/             built-in themes (add yours in index.ts)
    classic2014/      Twitter's 2014 web page: colours (light and night), layout, tweets, and the profile card and header it builds
    betterBlockedWords.tsx hide posts with muted words / phrases, block their authors
    twitterFixes.ts   fixes for X's own code
    consoleShortcuts.ts webpack and x-web helpers in the console
  core/               shared hooks plugins build on (feature switch resolvers, extension bridge)
  extension/          extension-only code: bridge content script, background script, network rulesets
  utils/              style helpers, router, storage, logger, network interceptors, MP4 → GIF
```

## How it hooks X

- **Webpack.** X is a webpack 5 app whose chunks are pushed onto `window.webpackChunk_twitter_responsive_web`. VibeX creates that array first and wraps `push`, so every module factory goes through the patcher before webpack installs it. It also captures webpack's `require` (`VibeX.webpack.wreq`) to search loaded modules.
- **CSP.** x.com's CSP blocks `eval` and `new Function`, and reports violations. Patched modules are compiled through an inline `<script>` that carries the page's own CSP nonce.
- **React.** VibeX doesn't bundle React. `.tsx` files compile against `@vibex/react/jsx-runtime`, a shim that forwards to X's own React 19 runtime, found through webpack. Import hooks from `@vibex/react`, never from `react`: a second React copy would break hooks.
- **Settings pages.** The Settings plugin patches X's settings route table to add `/settings/vibex`, `/about`, `/plugins` and `/plugins/:name` as real routes. X's router renders them in the detail column, and they appear in X's settings search. The pages are built from X's own `SettingsScreen`, `Pivot` and `BooleanItem` components, with plain-markup fallbacks if X renames one.

- **X's new app (x-web).** Most pages are now served by a new app (TanStack Router, Relay, ES modules from `abs.twimg.com/x-web`). There VibeX hooks X's React element creation, router, Relay store and feature switches (`src/xweb/`), and changes nothing until React has hydrated the server-rendered page, because any earlier change makes React throw a hydration error. API calls, such as BetterBlockedWords' blocks and muted-word reloads, go through X's own request helper, which `src/xweb/modules.ts` finds by importing X's already-loaded modules. VibeX never signs or forges requests itself. Known limits: some Experiments overrides need a reload, and a hard reload of `/settings/vibex` is served by the legacy app.

## Built-in plugins

| Plugin | What it does | How |
|---|---|---|
| Settings | The VibeX settings section | Patches X's settings nav and route table |
| CleanSidebar | Hide any sidebar item, More menu entries, or swap More for a Settings tab | Patches the nav tab array and the More menu item builder |
| SponsorBegone | Removes promoted posts/accounts/trends and other ads, blocks telemetry | Rewrites `includePromotedContent` in GraphQL requests, patches X's timeline entry pipeline to drop anything with `promotedMetadata`, answers X's telemetry endpoints locally |
| OldTwitterBranding | Bird logo and favicon, classic `#1DA1F2` blue, blue Tweet buttons, Tweet / Retweet / Twitter wording | Patches the logo icon, colour palettes, button styles and X's English string catalogs |
| NoGrok | Removes Grok and Grok Imagine (sidebar tab, post buttons, floating button, edit-image and profile "Edit with Imagine" buttons, prompts) blocks Grok edits of your media by default, and hides posts by or @mentioning @grok, and blocks X's background Grok requests | Answers `false` for X's Grok feature switches, hides the floating drawer, defaults the media "Block modifications by Grok" option to on, and filters timeline batches using posts classified from API responses (an all-Grok batch is left as-is so X doesn't keep fetching) |
| Experiments | Browse all of X's feature switches (server default vs. your account) and override them | Overrides through the FeatureSwitchesAPI resolver chain; no descriptions, since X publishes none and community lists only guess from names |
| NoUpsells | Hides Premium / Verified upsells, promo banners, app-load paywalls and "Boost" nudges | Turns off only switches that *display* upsells; paid features (`subscriptions_feature_*`, long video, …) are untouched |
| MediaDownloader | "Download photo / video / GIF" in every post's Share menu (all of a post's media), original quality. GIFs are saved as real `.gif` files (setting) | Adds an item to X's share-menu item table; respects creators who disabled downloads (setting). X stores GIFs as MP4s: `utils/gif.ts` decodes the frames with WebCodecs (or a hidden `<video>` where WebCodecs is missing) and encodes them with [gifenc](https://github.com/mattdesl/gifenc) using one shared palette and transparent unchanged pixels. Browsers that randomize canvas data (Firefox's resistFingerprinting, LibreWolf) get the MP4 |
| BetterBlockedWords | Hides or blocks the author of posts containing your X muted words (one action for all) and your own phrases or regexes (an action per phrase); counts posts hidden and users blocked | Filters X's timeline pipeline using posts from API responses and X's own post store (the home timeline restored from X's saved session is rechecked and pruned with X's `REMOVE_TWEETS` action). Reads muted words through X's API client; blocks through X's own Users `block` action, one every 3 s, max 50 per page load, never accounts you follow |
| TwitterFixes | Core: fixes for X's own code. Smoother scrolling, and profiles that can't break the page | Turns on two optimizations X wrote but ships disabled: `timeline_scroll_pointer_events_optimization` (no hover style recalcs while scrolling) and `responsive_web_offscreen_video_scroller_removal_enabled` (off-screen videos stop measuring their position on every scroll). Patches the profile header's location and the professional-profile spotlight lines (address, website, contact) to collapse line breaks and cap the length, since X's API accepts crafted text such as a 500,000-line "URL". Each fix can be turned off in its settings |
| FeatureSwitchesAPI | Core: one patch on X's FeatureSwitches class, shared by all switch-overriding plugins | `core/featureSwitches.ts` → `addSwitchResolver()` |
| ConsoleShortcuts | `vx` helpers in DevTools | — |
| BypassAgeVerification | Shows age-restricted media like other sensitive media (behind X's usual "Show" cover) instead of the age verification prompt | Turns off `rweb_age_assurance_flow_enabled`; nothing is sent to X |
| Themes | Restyles X with a theme (built in: **Twitter 2014**, with 2014's page layout and tweets, light or night) and your own CSS, picked under **Settings → VibeX → Themes**. New app only | See [Themes](#themes) |

### On X's new app (x-web)

The table above describes the legacy app. Every plugin also works on X's new app, through the hooks in `src/xweb/` instead of webpack patches:

| Plugin | On the new app |
|---|---|
| Settings | Adds VibeX to X's settings list and routes. A hard reload of `/settings/vibex` is served by the legacy app, where the page also works |
| CleanSidebar | Hides nav links and More-menu entries with CSS, and keeps a Settings (gear) link when the More menu is hidden |
| SponsorBegone | Drops promoted entries from every GraphQL timeline, answers video pre-roll ad requests with an empty list, and blocks telemetry as before |
| OldTwitterBranding | Swaps the logo and favicon, sets X's blue and button colour variables, renames text through X's i18n formatter and the page title, all after hydration |
| NoGrok | Same switches (applied after hydration), CSS for the floating drawer, and filters Grok posts from GraphQL timelines |
| Experiments | Lists X's switch defaults plus your account's values. Overrides apply right away, though some only take effect after a reload |
| NoUpsells | Same switches, applied after hydration |
| MediaDownloader | The Share menu item downloads all of a post's media, read from X's Relay store. Each photo and GIF also gets its own download button on hover (X's own Button component, top corner), and videos get "Download video" in the player's settings (cog) menu, replacing X's Premium-only item there and in the Share menu so nothing is listed twice |
| BetterBlockedWords | Filters GraphQL timelines. Muted words and blocks go through X's own API client (found in X's modules), followed by the same store update X's Block button makes. Same limits: one block every 3 s, 50 per page load, never accounts you follow or whose follow status is unknown |
| TwitterFixes | Keeps the profile header's location and website to one line with CSS (the new app already folds line breaks) |
| BypassAgeVerification | Clears the age-verification action from posts' visibility data, so X shows the media blurred behind "Show" |
| ConsoleShortcuts | Adds `vx.xweb`: router, app context, Relay store, `readRecord`, `findExport` |
| Themes | Only here: themes are written against the new app's CSS variables, and the legacy app is left as it is |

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

Then add it to `src/plugins/index.ts`.

- Write stylesheets as `css` tagged templates (`utils/css`), for `css:` and `addStyle()` alike. The extension builds minify each one with Lightning CSS and drop the tag; the userscript keeps it as-is. Interpolations work, except inside quoted CSS strings: such a template is left unminified.
- `start` and `stop` run live when the user toggles the plugin. Changing a setting restarts the plugin unless that setting has `restartNeeded: true`, which shows a "Reload needed" banner instead.
- `startEarly: true` starts the plugin at document-start instead of DOMContentLoaded, before X's bundles run (no DOM yet). SponsorBegone uses it so X's very first requests are already intercepted.
- `networkRules: { <rulesetId>: settings => boolean }` turns on a ruleset from `src/extension/rules/<id>.json` in extension builds (the userscript ignores it); keep the in-page interceptor too, so the userscript gets the same blocking.
- `addInterceptor()` from `utils/network` hooks every XHR, `fetch` and `sendBeacon` request: rewrite its URL or body, or block it (it then completes locally as an empty 200).
- `addResponseObserver()` from `utils/network` sees every completed XHR/`fetch` response read-only, before X's own handlers; `res.json()` parses lazily, so observers that filter by `res.url` first cost nothing.
- `settingsPanel` adds your own React component to the plugin's settings page, above its settings (BetterBlockedWords shows its counters there).
- Setting types are `boolean`, `string`, `number`, `select` and `custom` (your own React component that receives `{ value, set }`). The settings page is generated from them. A setting can also take `section` (groups it under a heading) and `disabled(settings)` (greys it out, e.g. under a parent toggle).

### Webpack patches

```ts
patches: [{
    find: 'testID:"helpCenterLink"',             // string that identifies the module
    replacement: {
        match: /link:"\/settings\/about"/,          // string or RegExp (use /g for every hit)
        replace: '$&,onClick:$self.handleClick',    // $self = this plugin object
    },
}],
handleClick() { /* ... */ },
```

Patches are applied only when the page loads, so toggling a plugin that has patches shows a "Reload needed" banner. Patched code can still read settings live: CleanSidebar's patches route X's data through `$self` functions that check the current settings, and its React wrapper re-renders on change. Patches that never matched are listed on the About page. Use `[\w$]+` rather than hard-coding minified variable names, because they change on every X deploy.

### Themes

Themes restyle X's new app (x-web) only. Its styles come from a small set of CSS variables on `<html>`: colours (`--x-bg-primary`, `--x-fg-primary`, `--x-fg-secondary`, `--x-fg-brand`, `--x-border-normal`, `--x-btn-primary`, `--x-btn-brand`, …), the font (`--x-font-brand`), text size (`--x-root-font-size`, `--x-font-scale`) and corner radius (`--x-radius-m`). A theme overrides those and adds rules of its own. The Themes plugin starts at document-start, so the theme is in place before X paints. It recognises the new app by the `data-app-version` attribute on `<html>`, which the legacy app's page doesn't have.

**Twitter 2014** recreates Twitter's web page from late 2014, with colours, fonts, sizes and layout taken from its October 2014 stylesheets (via the Wayback Machine):

- white columns on a `#F5F8FA` page, `#E1E8ED` borders, `#292F33` text and `#8899A6` secondary text;
- Helvetica Neue at 14px;
- `#0084B4` links and square-cornered `#55ACEE` buttons;
- square avatars;
- a gold `#FFAC33` Favorite star instead of the heart, and green `#5C913B` Retweets;
- the 46px top bar instead of the sidebar: Home, Notifications, Discover and Me on the left (X's other pages follow as icons), the bird in the middle, then search, messages, the settings cog (X's More menu), your avatar (the account menu) and the Tweet button;
- a 1190px page of three columns: your profile card (banner, avatar, TWEETS / FOLLOWING / FOLLOWERS) and trends on the left, the stream in the middle, and Who to follow, news and the footer on the right;
- 2014's tweets: a 48px square avatar in a 58px gutter, the bold name, @username and time on one line, 14px text (16px on profiles, 26px Helvetica Neue Light on a tweet's own page), "… retweeted" lines in small grey type, and a left-aligned row of small grey Reply, Retweet and Favorite actions with bold counts. X's view counts are hidden;
- on profiles, the full-width header photo with a stats bar under it (TWEETS, FOLLOWING, FOLLOWERS, FAVORITES, LISTS), the big avatar overlapping both, the Follow / Message / Edit profile buttons at the bar's right end, and the bio as a header card in the left column.

The top bar and columns are X's own elements, restyled with CSS (never moved, so React keeps working with them): unread counts, menus and the composer behave as usual. The profile card and the profile header are VibeX's own elements (`classic2014/dashboard.ts`), filled from X's REST API through X's own client (`account/verify_credentials`, `users/show`). They fail open: X's own profile header stays until the data is in, and stays if it can't be loaded. The layout needs a window at least 1220px wide; narrower windows get the colours and tweets on X's layout.

It follows X's Light or Dark display setting. Twitter had no dark mode in 2014, so in X's dark mode it uses the palette of the night mode Twitter added later (`#15202B` columns on `#10171E`, `#38444D` borders) with 2014's blues and layout. The palette is a set of `--vx14-*` variables per `data-theme`, so X's menus, dialogs and photo viewer, which carry their own `data-theme`, get the matching one. Pair it with OldTwitterBranding for the bird and the Tweet wording.

```ts
import { css } from "../utils/css";
import { defineTheme } from "./types";

export default defineTheme({
    id: "my-theme",                 // stored in settings; keep it stable
    name: "My theme",
    description: "Shown in the theme picker.",
    authors: ["you"],
    colorScheme: "light",           // optional: force X's light or dark mode underneath
    swatches: ["#fff", "#e0245e"],  // up to 4 colours for the picker
    css: css`
        :root, :root[data-theme], [data-theme] {
            --x-fg-brand: #e0245e !important;
        }
    `,
    start() { /* optional, for what CSS can't do; return a cleanup */ },
});
```

Then add it to `src/themes/index.ts`. Some notes:

- Override variables on `:root, :root[data-theme], [data-theme]` with `!important`. X sets them per theme with more specific selectors, and its menus and dialogs carry their own `data-theme`.
- X's `dark:` utility classes key on `data-theme="dark"`, so a light theme should set `colorScheme: "light"`. Otherwise users in X's dark mode get dark-mode hover washes on your light page.
- In browsers with `corner-shape` support, X sets `--x-radius-m` on each `.rounded-*` element itself. Override it there too (see `classic2014/colors.ts`).
- X's chat is a separate app in an open shadow root, which page stylesheets don't reach. The Themes plugin adds the theme's CSS (and the custom CSS) to open shadow roots as an adopted stylesheet. It leaves their `data-theme` alone (the chat puts it back), so tokens there are overridden only by `[data-theme]` rules with `!important`.
- `start()` runs once the theme is applied, from document-start on, before X has rendered. Wait for `afterHydration()` (in `src/xweb`) before adding elements to the page, keep them outside React's tree, and remove everything in the returned cleanup: themes are switched live.
- Icons are `<path>`s, so CSS `d: path("…")` can redraw one. The 2014 theme turns the Like heart (the `#icon-heart` sprite symbol and `svg[data-icon="icon-heart-fill"]`) into a star this way.

Custom CSS from the Themes page is applied after the theme, and also with X's default look.

### Console helpers

Enable **ConsoleShortcuts** to get a `vx` object in DevTools with `vx.findByProps(...)`, `vx.findByCode(...)`, `vx.searchModules("some string")` and `vx.source(id)`.
