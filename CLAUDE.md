# CLAUDE.md

VibeX is a client mod for X (Twitter) web, in the spirit of Vencord. One TypeScript source tree (`src/`) builds a userscript and Manifest V3 extensions for Chrome and Firefox. `README.md` covers the plugins, the plugin and theme APIs, and publishing. Read it before larger changes.

## Commands

```bash
npm run build                        # all targets → dist/ (extensions minified, userscript not)
npm run build -- --target=chrome     # one or more of userscript,chrome,firefox
npm run watch                        # unminified rebuilds
npm run typecheck                    # tsc --noEmit; CI runs this before building
```

There are no tests and no linter. Check a change with `npm run typecheck` and `npm run build`, then by loading it on x.com (`dist/chrome` as an unpacked extension, `dist/firefox/manifest.json` as a temporary add-on, or `dist/vibex.user.js` in a userscript manager).

`sign:firefox`, `publish:chrome` and `release` upload to the browser stores using credentials from `.env`. Run them only when asked. Pushes to `main` that touch `src/`, `assets/` or build config produce a nightly prerelease (`.github/` and `.forgejo/` workflows).

## Architecture

**Runtime.** Everything in `src/` (except `src/extension/`) runs in the page's own JS world at document-start, before X's scripts. `src/index.ts` registers the plugins, installs the hooks, starts the `startEarly` plugins, and starts the rest at DOMContentLoaded. The order matters: plugins register their patches before the webpack hook goes in. The script only runs in the top frame and does nothing if VibeX is already loaded.

**X serves two apps, and VibeX hooks both.** Only the hooks for the app that is serving the page fire. `isXWeb()` in `src/xweb/index.ts` tells which one that is.
- **Legacy webpack app** (`src/webpack/`). VibeX wraps `webpackChunk_twitter_responsive_web.push` and rewrites module factories as text with plugin `patches` (`find` a string, then `match`/`replace`; `$self` refers to the plugin object). x.com's CSP forbids `eval`, so patched modules are compiled in an inline `<script>` that carries the page's nonce. Patches apply only at page load. Minified names change on every X deploy, so match them with `[\w$]+` and never hard-code them.
- **New app, "x-web"** (`src/xweb/`: TanStack Router, Relay, native ES modules). These modules can't be patched, so VibeX catches X's objects at runtime instead: React and its JSX runtime (through an `Object.prototype` setter), the router (`__TSR_ROUTER__`, whose context holds Relay, feature switches and i18n), `__INITIAL_DATA__`, and GraphQL payloads (`relay.ts`, `timeline.ts`). **Change nothing in the DOM or React state before `afterHydration()`**: any earlier change makes React throw a hydration error. Make API calls through X's own client (`xweb/api.ts`, `xweb/modules.ts`). VibeX never signs or forges requests itself.

Most plugins handle both apps: webpack patches for the legacy app, and element hooks, Relay or GraphQL handlers, CSS or switches on x-web. Check `isXWeb()` when the code differs.

**React.** React is not bundled. `.tsx` files compile against `@vibex/react/jsx-runtime` (a tsconfig path to `src/webpack/react/`), which forwards to X's own React 19. Import hooks from `@vibex/react`, never from `react`: a second copy of React breaks hooks. `src/webpack/common.ts` exposes X's settings UI components (`SettingsScreen`, `Pivot`, `BooleanItem`) and has plain-markup fallbacks.

**Plugins** (`src/plugins/`). Define one with `definePlugin` (`types.ts`) and add it to `builtinPlugins` in `plugins/index.ts`. `manager.ts` owns the lifecycle: `start`/`stop` run live on toggle, and a setting change restarts the plugin unless the setting has `restartNeeded`. Settings live in X's localStorage under the `vibex:settings` key (`utils/storage.ts`); there are no GM_* grants. Shared building blocks:
- `core/featureSwitches.ts` `addSwitchResolver()`, the single hook point for overriding X's feature switches. It is used by Experiments, NoUpsells, NoGrok and others.
- `utils/network.ts` `addInterceptor()` (rewrite or block XHR, `fetch` and `sendBeacon`) and `addResponseObserver()` (read responses).
- `networkRules`, which turns on `declarativeNetRequest` rulesets in `src/extension/rules/<id>.json` (extension builds only). Keep an in-page interceptor as well, so the userscript blocks the same requests.

**Styles.** Write CSS as `css` tagged templates (`utils/css.ts`). `build.mjs` minifies each one with Lightning CSS in the extension builds and drops the tag. A template with an interpolation inside a quoted CSS string is left unminified. Invalid CSS fails the build.

**Themes** (`src/themes/`, applied by `plugins/themes.tsx`). They work on x-web only. Define one with `defineTheme` and register it in `themes/index.ts`. Themes override X's `--x-*` CSS variables on `:root, :root[data-theme], [data-theme]` with `!important`. Their CSS is also added to open shadow roots (X's chat). Elements a theme adds must stay outside React's tree, wait for `afterHydration()`, and be removed in the cleanup that `start()` returns, because themes switch live. `classic2014/` is the built-in example.

**Extension-only code** (`src/extension/`). `bridge.ts` is an isolated-world content script that relays `window.postMessage` traffic (`protocol.ts`) between the page and `background.ts`, which turns rulesets on and off and handles the toolbar button. `core/extensionBridge.ts` is the page side. The build-time constant `VIBEX_TARGET` (`"userscript" | "chrome" | "firefox"`, declared in `globals.d.ts`) gates code by target.

**Build** (`build.mjs`). esbuild bundles each target. The script also generates the manifests (Firefox add-on id `vibex@jakeayy.ch`, which must stay stable), renders Chrome's PNG icons from `assets/logo.svg`, and writes the zips. The userscript stays unminified because Greasy Fork rejects minified code. `VIBEX_BUILD=<n>` appends a fourth version component for nightlies.

## Conventions

- Commit subjects are short and imperative ("Add …", "Support …"), with no prefixes.
- The README's plugin table lists what each plugin does. Update it when that changes.
- Comment only code that would confuse a reader without one (complicated functions, long processes, workarounds for X's behaviour), and say why, not what. Use JSDoc for exported APIs. No section banners.
- Keep docs and comments short: no filler, no restating the code.
