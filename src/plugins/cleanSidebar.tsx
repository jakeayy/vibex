import type { ReactNode } from "@vibex/react";
import { findModuleByCode } from "../webpack";
import { getPluginSetting, isEnabled } from "./manager";
import { useSettingsVersion } from "./hooks";
import { BooleanItem, Description } from "./settings/components";
import { definePlugin, type CustomSettingApi } from "./types";
import { css } from "../utils/css";
import { navigate } from "../utils/router";
import { afterHydration, isXWeb, xContext, xweb } from "../xweb";

const NAME = "CleanSidebar";
const MORE = "AppTabBar_More_Menu";
const SETTINGS_TAB = "AppTabBar_Settings_Link";

const setting = <T,>(key: string) => getPluginSetting(NAME, key) as T;

/* ------------------------------- left sidebar ------------------------------- */

/** A tab descriptor from X's nav module (the array it renders the sidebar from). */
interface NavItem {
    label?: ReactNode;
    "aria-label"?: string;
    path?: string | { pathname: string };
    testID?: string;
    renderIcon?: unknown;
    renderMenu?: unknown;
    isActive?: boolean;
    [key: string]: unknown;
}

const pathOf = (p: NavItem["path"]) => (typeof p === "string" ? p : p?.pathname);

/** Stable identity for a tab: testID where X sets one, else its route. */
const navKey = (item: NavItem) => item.testID ?? pathOf(item.path) ?? String(item["aria-label"] ?? item.label);

/** Every tab X has rendered this session, for the settings list (key -> label). */
const knownNavItems = new Map<string, string>();

let iconFactory: ((icon: unknown, activeIcon?: unknown) => unknown) | undefined;
let gearIcon: unknown;

function settingsTab(more: NavItem): NavItem {
    gearIcon ??= findModuleByCode("M10.54 1.75h2.92l1.57 2.36")?.default;
    const { renderMenu, isActive, ...rest } = more;
    return {
        ...rest,
        "aria-label": "Settings",
        label: "Settings",
        path: "/settings",
        testID: SETTINGS_TAB,
        renderIcon: iconFactory && gearIcon ? iconFactory(gearIcon) : more.renderIcon,
    };
}

function processNav(items: NavItem[]): NavItem[] {
    for (const item of items) {
        const key = navKey(item);
        if (key !== MORE) knownNavItems.set(key, String(item.label ?? item["aria-label"] ?? key));
    }
    if (!isEnabled(NAME)) return items;

    const hidden = new Set(setting<string[]>("hiddenNav") ?? []);
    const replaceMore = setting<boolean>("hideMoreMenu");
    return items
        .filter(item => !hidden.has(navKey(item)))
        .map(item => (replaceMore && navKey(item) === MORE ? settingsTab(item) : item));
}

/** Re-renders the sidebar whenever VibeX settings change, so toggles apply live. */
function NavFilter({ items, render }: { items: NavItem[]; render(items: NavItem[]): ReactNode }) {
    useSettingsVersion();
    return <>{render(processNav(items))}</>;
}

/* ------------------------------ X's new app ------------------------------ */

// X's new app renders the sidebar on its server, so it's changed with CSS
// (by link target) rather than in React, which must hydrate it unchanged.
// Its items are keyed `xweb:<path>`, separately from the legacy app's.

/** The left sidebar's list of links (`nav` is labelled "Primary", but translated). */
const XWEB_NAV = 'nav:has(> a[href="/home"])';
const XWEB_PROFILE = "xweb:profile";

const viewerPath = () => {
    const name = xContext()?.viewerScreenName ?? xweb.initialData?.viewerScreenName;
    return typeof name === "string" ? `/${name}` : undefined;
};

/** Sidebar links X shows in its new app (key -> label), read from the page. */
function readXWebNav() {
    const profile = viewerPath()?.toLowerCase();
    for (const a of document.querySelectorAll<HTMLAnchorElement>(`${XWEB_NAV} > a[href^="/"]`)) {
        const href = a.getAttribute("href")!;
        const label = a.querySelector("[data-label]")?.getAttribute("data-label") ?? a.textContent?.trim() ?? href;
        knownNavItems.set(href.toLowerCase() === profile ? XWEB_PROFILE : `xweb:${href}`, label);
    }
}

const linkSelector = (key: string) => {
    const path = key === XWEB_PROFILE ? viewerPath() : key.slice("xweb:".length);
    return path ? `${XWEB_NAV} > a[href="${CSS.escape(path)}"]` : null;
};

/** More menu entries (they're links) for each setting, in X's new app. */
const moreSelectors: Record<string, string[]> = {
    hideLists: ['a[href$="/lists"]'],
    hideCommunities: ['a[href$="/communities"]'],
    hideCreatorStudio: ['a[href^="/i/jf/creators"]'],
    hideBusiness: ['a[href^="/i/verified-orgs"]', 'a[href="/i/verified"]', 'a[href^="/i/premium-business"]'],
    hideAds: ['a[href^="https://ads.x.com"]', 'a[href^="https://ads.twitter.com"]'],
    hideSpaces: ['a[href^="/i/spaces/start"]'],
};

function xwebCss() {
    const rules: string[] = [];
    for (const key of setting<string[]>("hiddenNav") ?? []) {
        const sel = key.startsWith("xweb:") && linkSelector(key);
        if (sel) rules.push(sel);
    }
    const all = setting<boolean>("hideMoreMenu");
    if (all) rules.push(`${XWEB_NAV} > button[data-slot="xds-menu-trigger"]`);
    for (const [key, sels] of Object.entries(moreSelectors)) {
        if (all || setting<boolean>(key)) rules.push(...sels.map(s => `[role="menu"] ${s}[role="menuitem"]`));
    }
    if (setting<boolean>("hideGrokDrawer")) {
        rules.push('[data-slot="xds-dock-window"]:has(> [data-slot="xds-dock-launcher"] svg[data-icon^="icon-logo-grok"])');
    }
    return rules.length ? `${rules.join(",\n")} { display: none !important; }` : "";
}

// X's own settings icons (icon-settings, icon-settings-fill).
const GEAR = "m13.46 1.75.3.45c.82 1.24 1.19 1.65 1.55 1.81.32.15.82.17 2.24-.15l.54-.13 2.17 2.17-.12.54c-.33 1.43-.3 1.92-.16 2.25.17.36.57.72 1.82 1.55l.45.3v2.92l-.45.3c-1.25.83-1.65 1.2-1.82 1.55-.14.33-.17.82.16 2.25l.12.54-2.17 2.17-.54-.13c-1.42-.32-1.92-.3-2.24-.15-.36.16-.73.57-1.56 1.81l-.3.45h-2.91l-.3-.45c-.83-1.24-1.2-1.65-1.56-1.81-.32-.15-.82-.17-2.24.15l-.54.13-2.17-2.17.12-.54c.33-1.43.3-1.92.16-2.25-.17-.36-.57-.72-1.82-1.55l-.44-.3v-2.92l.44-.3c1.25-.83 1.65-1.2 1.82-1.55.14-.33.17-.82-.16-2.25l-.12-.54L5.9 3.73l.54.13c1.42.32 1.92.3 2.24.15.36-.16.73-.57 1.56-1.81l.3-.45zm-1.86 2c-.63.93-1.25 1.7-2.09 2.08-.87.4-1.84.33-2.98.1l-.61.6c.23 1.14.3 2.11-.1 2.99-.38.84-1.14 1.45-2.07 2.09v.78c.93.64 1.7 1.25 2.08 2.1.4.87.32 1.84.09 2.97l.61.61c1.14-.23 2.1-.3 2.98.1.84.38 1.46 1.15 2.1 2.08h.78c.63-.93 1.25-1.7 2.09-2.08.88-.4 1.84-.33 2.98-.1l.61-.6c-.23-1.14-.3-2.11.1-2.99.38-.84 1.15-1.45 2.08-2.09v-.78c-.93-.64-1.7-1.25-2.09-2.1-.4-.87-.32-1.84-.09-2.97l-.61-.62c-1.14.24-2.1.31-2.98-.09-.84-.38-1.46-1.15-2.1-2.08zM14 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0m2 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0";
const GEAR_FILL = "M13.75 2.2c.83 1.24 1.2 1.65 1.56 1.81.32.15.82.17 2.24-.15l.54-.13 2.17 2.17-.12.54c-.33 1.43-.3 1.92-.16 2.25.17.36.57.72 1.82 1.55l.45.3v2.92l-.45.3c-1.25.83-1.65 1.2-1.82 1.55-.14.33-.17.82.16 2.25l.12.54-2.17 2.17-.54-.13c-1.42-.32-1.92-.3-2.24-.15-.36.16-.73.57-1.56 1.81l-.3.45h-2.91l-.3-.45c-.83-1.24-1.2-1.65-1.56-1.81-.32-.15-.82-.17-2.24.15l-.54.13-2.17-2.17.12-.54c.33-1.43.3-1.92.16-2.25-.17-.36-.57-.72-1.82-1.55l-.44-.3v-2.92l.44-.3c1.25-.83 1.65-1.2 1.82-1.55.15-.33.17-.82-.16-2.25l-.12-.54L5.9 3.73l.54.13c1.42.32 1.92.3 2.24.15.36-.16.73-.57 1.56-1.81l.3-.45h2.92zM12 8.75a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5";

/**
 * "Turn More into Settings" in X's new app: a copy of one of X's own sidebar
 * links (so it looks and behaves the same), pointing at /settings, next to
 * the hidden More button. Added only after hydration, outside React's
 * reach; re-added if X re-renders the sidebar without it.
 */
function keepSettingsLink(): () => void {
    const ID = "vx-settings-link";
    const ensure = () => {
        const nav = document.querySelector<HTMLElement>(XWEB_NAV);
        const more = nav?.querySelector(':scope > button[data-slot="xds-menu-trigger"]');
        const model = nav?.querySelector<HTMLAnchorElement>(':scope > a[href="/explore"], :scope > a[href="/home"]');
        if (!nav || !more || !model || nav.querySelector(`#${ID}`)) return;
        const link = model.cloneNode(true) as HTMLAnchorElement;
        link.id = ID;
        link.href = "/settings";
        link.removeAttribute("aria-current");
        link.setAttribute("aria-label", "Settings");
        const label = link.querySelector("[data-label]");
        if (label) {
            label.setAttribute("data-label", "Settings");
            label.textContent = "Settings";
        }
        // The link holds an outline icon and a filled one (shown when active).
        link.querySelectorAll("svg").forEach((svg, i) => {
            svg.setAttribute("viewBox", "0 0 24 24");
            svg.removeAttribute("data-icon");
            svg.innerHTML = `<path d="${i ? GEAR_FILL : GEAR}"></path>`;
        });
        link.addEventListener("click", e => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            navigate("/settings");
        });
        more.before(link);
    };
    let stopped = false;
    const observer = new MutationObserver(() => ensure());
    afterHydration(() => {
        if (stopped) return;
        ensure();
        observer.observe(document.body, { childList: true, subtree: true });
    });
    return () => {
        stopped = true;
        observer.disconnect();
        document.getElementById(ID)?.remove();
    };
}

function NavItemsSetting({ value, set }: CustomSettingApi<string[]>) {
    useSettingsVersion();
    const hidden = new Set(value ?? []);
    if (isXWeb()) readXWebNav();
    if (!knownNavItems.size) return <Description>Sidebar items appear here once X has shown the sidebar.</Description>;

    return <>
        <Description>Sidebar items to hide. The list comes from X itself, so new items show up here automatically.</Description>
        {[...knownNavItems].filter(([key]) => isXWeb() === key.startsWith("xweb:")).map(([key, label]) => (
            <BooleanItem
                key={key}
                name={key}
                label={`Hide ${label}`}
                checked={hidden.has(key)}
                onChange={(_, on) => {
                    const next = new Set(hidden);
                    on ? next.add(key) : next.delete(key);
                    set([...next]);
                }}
            />
        ))}
    </>;
}

/* --------------------------------- More menu -------------------------------- */

interface MenuItem { link?: string | { pathname: string }; [key: string]: unknown }

const moreTargets: Record<string, (link: string) => boolean> = {
    hideLists: l => /^\/[^/]+\/lists$/.test(l),
    hideCommunities: l => /^\/[^/]+\/communities$/.test(l),
    hideCreatorStudio: l => l.startsWith("/i/jf/creators"),
    hideBusiness: l => l.startsWith("/i/verified-orgs") || l === "/i/verified" || l.startsWith("/i/premium-business"),
    hideAds: l => /^https:\/\/ads\.(x|twitter)\.com/.test(l),
    hideSpaces: l => l.startsWith("/i/spaces/start"),
};

const childOfMore = (s: Record<string, any>) => !!s.hideMoreMenu;

export default definePlugin({
    name: NAME,
    description: "Hide sidebar items and More menu entries you never use.",
    authors: ["VibeX"],
    enabledByDefault: false,
    settings: {
        hiddenNav: { type: "custom", section: "Sidebar", description: "Sidebar items", default: [] as string[], component: NavItemsSetting },
        hideGrokDrawer: { type: "boolean", section: "Sidebar", description: "Hide the floating Grok button", default: false },
        hideMoreMenu: {
            type: "boolean",
            section: "More menu",
            description: "Hide everything in the More menu and turn the More button into a Settings link",
            default: false,
        },
        hideLists: { type: "boolean", description: "Hide Lists", section: "More menu", default: false, disabled: childOfMore },
        hideCommunities: { type: "boolean", description: "Hide Communities", section: "More menu", default: false, disabled: childOfMore },
        hideCreatorStudio: { type: "boolean", description: "Hide Creator Studio", section: "More menu", default: false, disabled: childOfMore },
        hideBusiness: { type: "boolean", description: "Hide Business", section: "More menu", default: false, disabled: childOfMore },
        hideAds: { type: "boolean", description: "Hide Ads", section: "More menu", default: false, disabled: childOfMore },
        hideSpaces: { type: "boolean", description: "Hide Create your Space", section: "More menu", default: false, disabled: childOfMore },
    },
    patches: [
        {
            // Left nav (module with the More tab): route the tab array through
            // NavFilter. `.map(cb)` on the returned object yields a React element.
            find: `testID:"${MORE}"`,
            replacement: [
                {
                    match: /children:([\w$]+)\.map\(\(([\w$]+),([\w$]+)\)=>\{let\{component:/,
                    replace: "children:$self.wrapNav($1).map(($2,$3)=>{let{component:",
                },
                {
                    // Borrow X's icon helper (Icon, ActiveIcon) => renderIcon from the More tab.
                    match: /rank:([\w$]+)\.rg\.More,renderIcon:\(0,([\w$]+\.[\w$]+)\)\(/,
                    replace: "rank:$1.rg.More,renderIcon:(0,$self.captureIconFactory($2))(",
                },
            ],
        },
        {
            // More menu: the item builder returns {coreItems, countrySpecificItems}.
            // (The same keys also appear in a destructuring pattern; the trailing
            // `})(` only matches the returned object.)
            find: "{coreItems:",
            replacement: {
                match: /,\{coreItems:([\w$]+),countrySpecificItems:([\w$]+)\}\}\)\(/,
                replace: ",$self.filterMoreMenu({coreItems:$1,countrySpecificItems:$2})})(",
            },
        },
    ],

    wrapNav(items: NavItem[]) {
        return { map: (fn: (item: NavItem, i: number) => ReactNode) => <NavFilter items={items} render={list => list.map(fn)} /> };
    },

    captureIconFactory<F extends (...a: any[]) => unknown>(factory: F): F {
        iconFactory = factory;
        return factory;
    },

    filterMoreMenu(menu: { coreItems: MenuItem[]; countrySpecificItems: unknown }) {
        if (!isEnabled(NAME)) return menu;
        const all = setting<boolean>("hideMoreMenu");
        const active = Object.keys(moreTargets).filter(k => all || setting<boolean>(k));
        if (!active.length) return menu;
        return {
            ...menu,
            coreItems: menu.coreItems.filter(item => {
                const link = pathOf(item.link);
                return !link || !active.some(k => moreTargets[k](link));
            }),
        };
    },

    start({ settings, addStyle, onStop }) {
        // The floating Grok drawer isn't part of the nav array, so it stays CSS.
        if (settings.hideGrokDrawer) addStyle(css`[data-testid="GrokDrawer"] { display: none !important; }`);
        if (!isXWeb()) return;
        const rules = xwebCss();
        if (rules) addStyle(rules);
        if (settings.hideMoreMenu) onStop(keepSettingsLink());
    },
});
