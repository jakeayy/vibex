// The parts of Twitter's 2014 layout that X has no element for, built as
// VibeX's own DOM next to X's page (never inside React's tree):
//
//  - the dashboard profile card at the top of the left column, on every page
//    but profiles: banner, avatar, name, and TWEETS / FOLLOWING / FOLLOWERS;
//  - the profile canopy: the full-width header photo and the stats bar under
//    it (TWEETS, FOLLOWING, FOLLOWERS, FAVORITES, LISTS) with the avatar.
//
// Both fail open: they are shown, and X's own elements they replace hidden
// (by layout.ts, keyed on attributes set here), only once the data is in.
// The data comes from X's own REST client: account/verify_credentials for
// the viewer, users/show for a profile.
import { afterHydration, navigateXWeb, xweb } from "../../xweb";
import { xRequest } from "../../xweb/api";
import { onRouteChange } from "../../utils/router";
import { Logger } from "../../utils/logger";

const logger = new Logger("Twitter 2014", "#55acee");

/** <html> attributes layout.ts keys on. */
export const ATTR = {
    /** Which kind of page this is: "profile", "full" (X's full-width pages) or "page". */
    page: "data-vx-2014-page",
    /** Set while the dashboard card is on screen. */
    dash: "data-vx-2014-dash",
    /** Set while the profile canopy is on screen. */
    canopy: "data-vx-2014-canopy",
};

interface User {
    id_str: string;
    name: string;
    screen_name: string;
    profile_image_url_https?: string;
    profile_banner_url?: string;
    profile_link_color?: string;
    statuses_count: number;
    friends_count: number;
    followers_count: number;
    favourites_count: number;
    listed_count: number;
}

/* --------------------------------- data --------------------------------- */

const users = new Map<string, Promise<User | null>>();
let viewer: Promise<User | null> | undefined;

async function getJson(path: string): Promise<User | null> {
    try {
        const user = await (await xRequest(path)).json();
        return user?.screen_name ? user : null;
    } catch (e) {
        logger.warn(`Couldn't load ${path}`, e);
        return null;
    }
}

function getViewer() {
    return viewer ??= getJson("/1.1/account/verify_credentials.json?skip_status=1&include_entities=false");
}

function getUser(screenName: string) {
    const key = screenName.toLowerCase();
    let p = users.get(key);
    if (!p) {
        p = getJson(`/1.1/users/show.json?screen_name=${encodeURIComponent(screenName)}&include_entities=false`);
        users.set(key, p);
        // A failed lookup (a network error, say) can be tried again on the next visit.
        p.then(u => { if (!u) users.delete(key); });
    }
    return p;
}

/* ---------------------------------- DOM --------------------------------- */

type Child = Node | string | null | undefined | false;

function h(tag: string, props: Record<string, string | undefined> = {}, ...children: Child[]) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (v != null) el.setAttribute(k, v);
    for (const c of children) if (c) el.append(c);
    return el;
}

const number = (n: number) => n.toLocaleString(document.documentElement.lang || undefined);
/** 2014's short counts: 1,234 up to 10,000, then 12.3K and 1.2M. */
function short(n: number) {
    if (n < 10_000) return number(n);
    if (n < 1_000_000) return `${+(n / 1000).toFixed(n < 100_000 ? 1 : 0)}K`;
    return `${+(n / 1_000_000).toFixed(1)}M`;
}

const avatar = (u: User, size: "bigger" | "400x400") =>
    u.profile_image_url_https?.replace(/_normal(?=\.\w+$)/, `_${size}`);
const banner = (u: User, size: string) => u.profile_banner_url && `${u.profile_banner_url}/${size}`;

/** Links inside VibeX's elements go through X's router, like X's own. */
function onClick(e: MouseEvent) {
    const a = (e.target as Element).closest?.("a[href^='/']");
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (navigateXWeb(a.getAttribute("href")!)) e.preventDefault();
}

function stat(href: string, label: string, value: number, title: string) {
    return h("li", {},
        h("a", { href, title: `${number(value)} ${title}` },
            h("span", { class: "vx-stat-label" }, label),
            h("span", { class: "vx-stat-value" }, short(value))));
}

function dashboardCard(u: User) {
    const home = `/${u.screen_name}`;
    const bg = banner(u, "600x200");
    return h("div", { class: "vx-2014-dash", role: "complementary", "aria-label": "Your profile" },
        h("a", { class: "vx-dash-bg", href: home, tabindex: "-1", style: bg ? `background-image:url("${bg}")` : undefined }),
        h("div", { class: "vx-dash-user" },
            h("a", { class: "vx-dash-avatar", href: home, tabindex: "-1" }, h("img", { src: avatar(u, "bigger"), alt: "" })),
            h("a", { class: "vx-dash-name", href: home }, u.name),
            h("a", { class: "vx-dash-handle", href: home }, "@", h("b", {}, u.screen_name))),
        h("ul", { class: "vx-stats" },
            stat(home, "Tweets", u.statuses_count, "Tweets"),
            stat(`${home}/following`, "Following", u.friends_count, "Following"),
            stat(`${home}/followers`, "Followers", u.followers_count, "Followers")));
}

function canopy(u: User, path: string) {
    const home = `/${u.screen_name}`;
    const bg = banner(u, "1500x500");
    const tab = (href: string, label: string, value: number, title: string) => {
        const li = stat(href, label, value, title);
        if (href.toLowerCase() === path.toLowerCase()) li.setAttribute("aria-current", "page");
        return li;
    };
    return h("div", { class: "vx-2014-canopy" },
        h("div", { class: "vx-canopy-header", style: bg ? `background-image:url("${bg}")` : undefined },
            bg && h("a", { href: `${home}/header_photo`, "aria-label": "Header photo", class: "vx-canopy-photo" })),
        h("div", { class: "vx-canopy-nav" },
            h("div", { class: "vx-canopy-inner" },
                h("a", { class: "vx-canopy-avatar", href: `${home}/photo`, "aria-label": "Profile photo" },
                    h("img", { src: avatar(u, "400x400"), alt: "" })),
                h("ul", { class: "vx-stats" },
                    tab(home, "Tweets", u.statuses_count, "Tweets"),
                    tab(`${home}/following`, "Following", u.friends_count, "Following"),
                    tab(`${home}/followers`, "Followers", u.followers_count, "Followers"),
                    tab(`${home}/likes`, "Favorites", u.favourites_count, "Favorites"),
                    tab(`${home}/lists`, "Lists", u.listed_count, "Lists")))));
}

/* -------------------------------- updating ------------------------------- */

function pageKind(): { kind: "profile" | "full" | "page"; username?: string } {
    const matches: any[] = xweb.router?.state.matches ?? [];
    const ids = matches.map(m => String(m.routeId));
    if (ids.some(id => id.startsWith("/_full-width"))) return { kind: "full" };
    if (ids.some(id => id.startsWith("/$username/_profile")))
        return { kind: "profile", username: matches.at(-1)?.params?.username };
    return { kind: "page" };
}

export function startLayout() {
    const root = document.documentElement;
    const host = h("div", { id: "vx-2014" });
    host.addEventListener("click", onClick);
    let dash: HTMLElement | undefined;
    let canopyEl: HTMLElement | undefined;
    let canopyFor = "";
    let stopped = false;
    let run = 0;

    // The left column leaves room for the card at its top.
    const ro = new ResizeObserver(() => {
        if (dash?.isConnected) root.style.setProperty("--vx-2014-dash-h", `${dash.offsetHeight}px`);
    });

    async function update() {
        if (stopped) return;
        const id = ++run;
        const { kind, username } = pageKind();
        root.setAttribute(ATTR.page, kind);
        if (!host.isConnected) document.body.append(host);

        const path = location.pathname.replace(/\/$/, "");
        // Only for the profile the URL shows: the router's matches and the
        // URL could disagree for a moment mid-navigation.
        if (kind === "profile" && username && path.split("/")[1]?.toLowerCase() === username.toLowerCase()) {
            if (canopyFor !== path) {
                const u = await getUser(username);
                if (stopped || id !== run) return;
                canopyEl?.remove();
                const ok = u?.screen_name.toLowerCase() === username.toLowerCase();
                canopyEl = ok ? canopy(u!, path) : undefined;
                canopyFor = ok ? path : "";
                if (canopyEl) host.append(canopyEl);
            }
        } else {
            canopyEl?.remove();
            canopyEl = undefined;
            canopyFor = "";
        }
        root.toggleAttribute(ATTR.canopy, !!canopyEl);

        if (kind === "page") {
            if (!dash) {
                const u = await getViewer();
                if (stopped || id !== run) return;
                if (u) {
                    dash = dashboardCard(u);
                    ro.observe(dash);
                }
            }
            if (dash && !dash.isConnected) host.prepend(dash);
        } else {
            dash?.remove();
        }
        root.toggleAttribute(ATTR.dash, !!dash?.isConnected);
    }

    const unsubs: (() => void)[] = [];
    afterHydration(() => {
        if (stopped) return;
        update();
        const router = xweb.router;
        if (router) unsubs.push(router.subscribe("onResolved", () => update()));
        else unsubs.push(onRouteChange(() => update()));
    });

    return () => {
        stopped = true;
        unsubs.forEach(fn => fn());
        ro.disconnect();
        host.remove();
        for (const a of Object.values(ATTR)) root.removeAttribute(a);
        root.style.removeProperty("--vx-2014-dash-h");
    };
}
