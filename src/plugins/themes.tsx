import { builtinThemes, getTheme, NO_THEME } from "../themes";
import { isXWeb } from "../xweb";
import { isEnabled, setPluginEnabled } from "./manager";
import { Pivot } from "./settings/components";
import { definePlugin, type CustomSettingApi } from "./types";

const NAME = "Themes";

/* ------------------------------- applying ------------------------------- */

/**
 * Keeps X in one colour scheme while a theme needs it. X sets `data-theme`
 * on <html> from the user's display settings (and again when they change
 * it); this puts it back each time, and restores X's latest choice at the end.
 */
function forceColorScheme(root: HTMLElement, scheme: "light" | "dark") {
    let xChoice = root.getAttribute("data-theme");
    const mo = new MutationObserver(() => {
        const value = root.getAttribute("data-theme");
        if (value === scheme) return;
        xChoice = value;
        root.setAttribute("data-theme", scheme);
    });
    // X doesn't check attributes when it hydrates, so this can go in right away.
    if (xChoice !== scheme) root.setAttribute("data-theme", scheme);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
        mo.disconnect();
        if (xChoice == null) root.removeAttribute("data-theme");
        else root.setAttribute("data-theme", xChoice);
    };
}

/**
 * X's chat is an app of its own, rendered into an open shadow root with its
 * own copy of X's colour tokens and its own `data-theme`; page stylesheets
 * don't reach it. This adds the theme's CSS to every open shadow root
 * (those there now, and new ones as X attaches them) as an adopted
 * stylesheet.
 *
 * Only the stylesheet: the chat keeps its own `data-theme` (it puts it back
 * when changed, and fighting it locks up the page). Themes override X's
 * tokens on any `[data-theme]` with !important, so the colours follow the
 * theme either way.
 */
function themeShadowRoots(css: string) {
    const sheet = new CSSStyleSheet();
    try {
        sheet.replaceSync(css);
    } catch {
        return () => {};
    }
    const roots = new Map<ShadowRoot, MutationObserver>();

    // Adds the sheet if the root doesn't have it. Assigning adoptedStyleSheets
    // changes no DOM, so the observer below never sees its own work.
    const ensure = (sr: ShadowRoot) => {
        if (!sr.adoptedStyleSheets.includes(sheet)) sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, sheet];
    };

    function apply(sr: ShadowRoot) {
        if (roots.has(sr)) return;
        ensure(sr);
        // X may replace a root's stylesheets as it renders; check again when its content changes.
        const mo = new MutationObserver(() => ensure(sr));
        mo.observe(sr, { childList: true });
        roots.set(sr, mo);
    }

    const proto = Element.prototype;
    const attachShadow = proto.attachShadow;
    const patched = function (this: Element, init: ShadowRootInit) {
        const sr = attachShadow.call(this, init);
        // X fills it right after; the style goes in once it has.
        if (init.mode === "open") queueMicrotask(() => apply(sr));
        return sr;
    };
    proto.attachShadow = patched;
    for (const el of document.querySelectorAll("*")) if (el.shadowRoot) apply(el.shadowRoot);

    return () => {
        if (proto.attachShadow === patched) proto.attachShadow = attachShadow;
        roots.forEach((mo, sr) => {
            mo.disconnect();
            sr.adoptedStyleSheets = sr.adoptedStyleSheets.filter(s => s !== sheet);
        });
        roots.clear();
    };
}

/**
 * Runs `fn` with <html> as soon as the parser inserts it. At document-start
 * there's no <html> yet; it arrives with its attributes (data-app-version)
 * before anything is painted. Returns a cancel function.
 */
function withRoot(fn: (root: HTMLElement) => void) {
    if (document.documentElement) {
        fn(document.documentElement);
        return () => {};
    }
    const mo = new MutationObserver(() => {
        if (!document.documentElement) return;
        mo.disconnect();
        fn(document.documentElement);
    });
    mo.observe(document, { childList: true });
    return () => mo.disconnect();
}

/* ---------------------------------- UI ---------------------------------- */

const CHECK = "M9.2 17.6 4.4 12.8l1.4-1.4 3.4 3.4 9-9 1.4 1.4z";

function Swatches({ colors }: { colors: string[] }) {
    return (
        <span className="vx-swatches" aria-hidden="true">
            {colors.slice(0, 4).map((c, i) => <span key={i} style={{ background: c }} />)}
        </span>
    );
}

const X_DEFAULT = {
    id: NO_THEME,
    name: "X's default",
    description: "X as it comes, in the Light or Dark mode from X's display settings.",
    swatches: ["#000", "#1d9bf0", "#fff", "#71767b"],
};

/** The list of themes; picking one applies it right away. */
export function ThemePicker({ value, set }: CustomSettingApi<string>) {
    const current = getTheme(value) ? value : NO_THEME;
    return <>
        {[X_DEFAULT, ...builtinThemes].map(theme => (
            <Pivot
                key={theme.id}
                label={theme.name}
                description={theme.description}
                thumbnail={<Swatches colors={theme.swatches ?? []} />}
                withoutArrow
                onPress={() => { if (theme.id !== current) set(theme.id); }}
                renderRightContent={() => (theme.id === current
                    ? <svg className="vx-check" viewBox="0 0 24 24" aria-label="Selected"><path d={CHECK} /></svg>
                    : null)}
            />
        ))}
    </>;
}

/** Your own CSS, applied after the theme's (so it wins at equal specificity). */
export function CustomCssEditor({ value, set }: CustomSettingApi<string>) {
    return (
        <div className="vx-field">
            <label htmlFor="vx-custom-css">
                Applied on top of the theme, also with X's default look. X's colours are CSS variables
                (--x-bg-primary, --x-fg-primary, --x-btn-brand, …), so most changes are a few lines.
                Saved when you leave the field.
            </label>
            <textarea
                id="vx-custom-css"
                className="vx-input vx-textarea"
                spellCheck={false}
                placeholder={":root, [data-theme] {\n    --x-fg-brand: #e0245e !important;\n}"}
                defaultValue={value ?? ""}
                onBlur={e => { if (e.currentTarget.value !== value) set(e.currentTarget.value); }}
            />
        </div>
    );
}

/** For the Themes page: turns the plugin on too, so choosing a theme always shows it. */
export function enableThemes() {
    if (!isEnabled(NAME)) setPluginEnabled(NAME, true);
}

/* -------------------------------- plugin -------------------------------- */

export default definePlugin({
    name: NAME,
    description: "Restyles X with a theme, such as Twitter's look from 2014, and your own CSS. Themes apply to X's new app.",
    authors: ["VibeX"],
    enabledByDefault: true,
    // At document-start, so the theme is there before X paints its page.
    startEarly: true,
    settings: {
        theme: {
            type: "custom",
            section: "Theme",
            description: "Theme",
            default: NO_THEME as string,
            component: ThemePicker,
        },
        customCss: {
            type: "custom",
            section: "Custom CSS",
            description: "Custom CSS",
            default: "" as string,
            component: CustomCssEditor,
        },
    },

    start({ settings, addStyle, onStop, logger }) {
        onStop(withRoot(root => {
            // Themes are written against X's new app (x-web) and its CSS
            // variables; the legacy app is left as it is.
            if (!isXWeb()) return;

            const theme = getTheme(settings.theme);
            if (theme) {
                addStyle(theme.css);
                if (theme.colorScheme) onStop(forceColorScheme(root, theme.colorScheme));
                try {
                    const cleanup = theme.start?.();
                    if (cleanup) onStop(cleanup);
                } catch (e) {
                    logger.error(`Theme ${theme.id} failed to start`, e);
                }
            }
            if (settings.customCss?.trim()) addStyle(settings.customCss);

            const shadowCss = [theme?.css, settings.customCss].filter(s => s?.trim()).join("\n");
            if (shadowCss) onStop(themeShadowRoots(shadowCss));
        }));
    },
});
