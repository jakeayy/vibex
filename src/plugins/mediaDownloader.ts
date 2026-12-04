import { findModuleByCode } from "../webpack";
import { addElementHook, createXElement, xweb } from "../xweb";
import { readRecord } from "../xweb/relay";
import { getPluginSetting, isEnabled } from "./manager";
import { definePlugin } from "./types";

const NAME = "MediaDownloader";
const DOWNLOAD_ICON = "M11.99 16l-5.7-5.7L7.7 8.88l3.29 3.3V2.59h2v9.59";

interface Media {
    type: "photo" | "video" | "animated_gif";
    media_url_https?: string;
    video_info?: { variants?: { content_type: string; url: string; bitrate?: number }[] };
    allow_download_status?: { allow_download?: boolean };
}

interface Tweet {
    id_str: string;
    user?: { screen_name?: string };
    retweeted_status?: Tweet;
    extended_entities?: { media?: Media[] };
}

interface Download {
    url: string;
    filename: string;
}

/** Highest-quality file for each attachment of a post. */
function downloads(tweet: Tweet): Download[] {
    const post = tweet.retweeted_status ?? tweet;
    const media = post.extended_entities?.media ?? [];
    const respect = !!getPluginSetting(NAME, "respectCreators");
    const who = post.user?.screen_name ?? "post";

    return media.flatMap((m, i): Download[] => {
        if (respect && m.allow_download_status?.allow_download === false) return [];
        const name = `${who}-${post.id_str}${media.length > 1 ? `-${i + 1}` : ""}`;
        if (m.type === "photo" && m.media_url_https) {
            // .../media/ID.jpg -> .../media/ID?format=jpg&name=orig (original resolution)
            const match = m.media_url_https.match(/^(.*)\.(\w+)$/);
            if (!match) return [];
            return [{ url: `${match[1]}?format=${match[2]}&name=orig`, filename: `${name}.${match[2]}` }];
        }
        const best = (m.video_info?.variants ?? [])
            .filter(v => v.content_type === "video/mp4")
            .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
        return best ? [{ url: best.url, filename: `${name}.mp4` }] : [];
    });
}

/** Saves a file under a chosen name. X's media hosts allow CORS from x.com. */
async function save({ url, filename }: Download) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const href = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30_000);
}

function label(tweet: Tweet, count: number) {
    if (count > 1) return `Download ${count} media files`;
    const type = (tweet.retweeted_status ?? tweet).extended_entities?.media?.[0]?.type;
    return type === "photo" ? "Download photo" : type === "animated_gif" ? "Download GIF" : "Download video";
}

let downloadIcon: unknown;

/* ------------------------------ X's new app ------------------------------ */

// X's new share menu (ShareMenuContent) has a "Download video" item of its
// own, for Premium subscribers only, and nothing for photos. VibeX wraps the
// component and appends its own item, built with X's menu item component.

/** X's download icon (icon-download), as X's icon components render it. */
const XWEB_DOWNLOAD = "M13 3v9.59l3.3-3.3 1.4 1.42-5.7 5.7-5.7-5.7 1.4-1.42 3.3 3.3V3zM4 17v4h16v-4h2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4z";

function DownloadIcon(props: Record<string, unknown>) {
    return createXElement("svg", {
        xmlns: "http://www.w3.org/2000/svg",
        fill: "currentColor",
        viewBox: "0 0 24 24",
        width: "1em",
        height: "1em",
        "data-icon": "icon-download",
        ...props,
        children: createXElement("path", { d: XWEB_DOWNLOAD }),
    });
}

/** Rebuilds the legacy shape `downloads()` reads from a post's record in X's Relay store. */
function postFromStore(ref: any): Tweet | undefined {
    const id = ref?.__id;
    if (typeof id !== "string") return;
    const rec = readRecord(id, 6);
    if (!rec?.rest_id) return;
    const media = (rec.media_entities2 ?? []).filter(Boolean).map((m: any): Media => ({
        type: m.type,
        media_url_https: m.media_url_https ?? undefined,
        video_info: m.video_info ? { variants: (m.video_info.variants ?? []).filter(Boolean) } : undefined,
        allow_download_status: m.allow_download_status ?? undefined,
    }));
    return {
        id_str: rec.rest_id,
        user: { screen_name: rec.core?.user_results?.result?.core?.screen_name },
        extended_entities: { media },
    };
}

const LAZY = Symbol.for("react.lazy");
const MEMO = Symbol.for("react.memo");
const FORWARD_REF = Symbol.for("react.forward_ref");

/** Whether `type` is a component `renderComponent` can call. */
const isComponent = (type: any) => typeof type === "function" || [LAZY, MEMO, FORWARD_REF].includes(type?.$$typeof);

/**
 * Renders a component as a plain call, so its hooks become the caller's.
 * Lazy components are resolved the way React does (suspending while they load).
 */
function renderComponent(type: any, props: Record<string, any>): any {
    for (;;) {
        if (typeof type === "function") return type(props);
        if (type?.$$typeof === LAZY) type = type._init(type._payload);
        else if (type?.$$typeof === MEMO) type = type.type;
        else if (type?.$$typeof === FORWARD_REF) return type.render(props, null);
        else return null;
    }
}

const wrappedMenus = new WeakMap<object, Function>();

/**
 * ShareMenuContent (lazily loaded), plus a download item when the post has
 * media. X also passes the same props through a small wrapper component per
 * post; wrapping that one too is harmless (its output has no items, and it
 * creates the real menu through jsx, where this hook sees it).
 */
function wrapShareMenu(Original: object) {
    let Wrapped = wrappedMenus.get(Original);
    if (Wrapped) return Wrapped;
    Wrapped = function VibeXShareMenu(props: Record<string, any>) {
        if (!isEnabled(NAME)) return renderComponent(Original, props);
        // X's own "Download video" item (Premium only) would duplicate this one.
        const out = renderComponent(Original, props.downloadUrl == null ? props : { ...props, downloadUrl: null });
        const items: any[] = out?.props?.children;
        // X's menu item: any of the items it rendered ({icon, onClick, children}).
        const Item = Array.isArray(items) && items.find(c => c?.props?.icon && typeof c.props.onClick === "function")?.type;
        if (!Item) return out;
        const post = postFromStore(props.tweet);
        const files = post ? downloads(post) : [];
        if (!files.length) return out;
        const item = createXElement(Item, {
            icon: createXElement(DownloadIcon, { "aria-hidden": true }),
            onClick: async () => {
                props.onClose?.();
                for (const file of files) {
                    try { await save(file); } catch (e) { console.error("[VibeX] download failed", e); }
                }
            },
            children: label(post!, files.length),
        }, "vibex-download");
        return createXElement(xweb.jsxRuntime!.Fragment, { children: [out, item] });
    };
    wrappedMenus.set(Original, Wrapped);
    return Wrapped;
}

export default definePlugin({
    name: NAME,
    description: "Adds \"Download photo / video\" to the Share menu of posts with media, saving the original quality.",
    authors: ["VibeX"],
    settings: {
        respectCreators: {
            type: "boolean",
            description: "Respect creators who turned off downloads for their media",
            default: true,
        },
    },
    patches: [
        {
            // Share menu builder: a list of action keys (f) looked up in a table
            // of item factories (w). Add our own key and factory, and drop X's
            // own "Download video" (Premium) when ours is there.
            find: "responsive_web_media_download_video_share_menu_enabled",
            replacement: {
                match: /(\(function\(([\w$]+),[\w$]+,[\w$]+,[\w$]+\)\{let\{bookmarked:[\w$]+\}=\2\.retweeted_status\?\?\2,[\s\S]*?)([\w$]+)=\[([\w$]+)\.DM,([^\]]*)\],([\w$]+)=\{\[\4\.BOOKMARK\]:/,
                replace: '$1$3=$self.menuKeys([$4.DM,$5],$4.DOWNLOAD_VIDEO,$2),$6={vibexDownload:()=>$self.menuItems($2),[$4.BOOKMARK]:',
            },
        },
    ],

    start({ onStop }) {
        onStop(addElementHook((type, props, key) => {
            if (typeof props.getShareUrl !== "function" || !props.tweet || !isComponent(type)) return;
            if (!("photoUrl" in props) || !("downloadUrl" in props)) return;
            return createXElement(wrapShareMenu(type), props, key);
        }));
    },

    /** The share menu's action keys: X's, plus ours in place of X's own download item. */
    menuKeys(keys: unknown[], nativeDownload: unknown, tweet: Tweet) {
        if (!isEnabled(NAME) || !tweet || !downloads(tweet).length) return keys;
        return [...keys.filter(k => nativeDownload === undefined || k !== nativeDownload), "vibexDownload"];
    },

    menuItems(tweet: Tweet) {
        if (!isEnabled(NAME) || !tweet) return [];
        const files = downloads(tweet);
        if (!files.length) return [];
        downloadIcon ??= findModuleByCode(DOWNLOAD_ICON)?.default;
        return [{
            text: label(tweet, files.length),
            Icon: downloadIcon,
            onClick: async () => {
                for (const file of files) {
                    try { await save(file); } catch (e) { console.error("[VibeX] download failed", e); }
                }
            },
        }];
    },
});
