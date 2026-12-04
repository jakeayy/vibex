import { useEffect, useState } from "@vibex/react";
import { mp4ToGif } from "../utils/gif";
import { Logger } from "../utils/logger";
import { findModuleByCode } from "../webpack";
import { addElementHook, afterHydration, createXElement, isHydrated, isXWeb, xweb } from "../xweb";
import { lazyXExport } from "../xweb/modules";
import { readRecord } from "../xweb/relay";
import { getPluginSetting, isEnabled } from "./manager";
import { definePlugin } from "./types";

const NAME = "MediaDownloader";
const DOWNLOAD_ICON = "M11.99 16l-5.7-5.7L7.7 8.88l3.29 3.3V2.59h2v9.59";
const logger = new Logger(NAME, "#38bdf8");

interface Media {
    id_str?: string;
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
    kind: "photo" | "video" | "gif";
}

/** The highest-quality file of one attachment, if it can be downloaded. */
function mediaDownload(post: Tweet, m: Media, index: number, total: number): Download | undefined {
    if (getPluginSetting(NAME, "respectCreators") && m.allow_download_status?.allow_download === false) return;
    const name = `${post.user?.screen_name ?? "post"}-${post.id_str}${total > 1 ? `-${index + 1}` : ""}`;
    if (m.type === "photo") {
        // .../media/ID.jpg -> .../media/ID?format=jpg&name=orig (original resolution)
        const match = m.media_url_https?.match(/^(.*)\.(\w+)$/);
        return match ? { url: `${match[1]}?format=${match[2]}&name=orig`, filename: `${name}.${match[2]}`, kind: "photo" } : undefined;
    }
    const best = (m.video_info?.variants ?? [])
        .filter(v => v.content_type === "video/mp4")
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
    return best && { url: best.url, filename: `${name}.mp4`, kind: m.type === "animated_gif" ? "gif" : "video" };
}

/** Every attachment of a post that can be downloaded. */
function downloads(tweet: Tweet): Download[] {
    const post = tweet.retweeted_status ?? tweet;
    const media = post.extended_entities?.media ?? [];
    return media.flatMap((m, i) => mediaDownload(post, m, i, media.length) ?? []);
}

/**
 * Saves a file under its name. X's media hosts allow CORS from x.com. GIFs
 * (MP4s on X) are converted to .gif first unless that's turned off.
 */
async function save(download: Download, onProgress?: (fraction: number) => void) {
    const res = await fetch(download.url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${download.url}`);
    let blob = await res.blob();
    let filename = download.filename;
    if (download.kind === "gif" && getPluginSetting(NAME, "gifAsGif")) {
        try {
            blob = await mp4ToGif(blob, onProgress);
            filename = filename.replace(/\.mp4$/, ".gif");
        } catch (e) {
            logger.error("Couldn't convert the GIF, saving X's MP4 instead", e);
        }
    }
    const href = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30_000);
}

async function saveAll(files: Download[]) {
    for (const file of files) {
        try { await save(file); } catch (e) { logger.error("Download failed", e); }
    }
}

function label(tweet: Tweet, count: number) {
    if (count > 1) return `Download ${count} media files`;
    const type = (tweet.retweeted_status ?? tweet).extended_entities?.media?.[0]?.type;
    return type === "photo" ? "Download photo" : type === "animated_gif" ? "Download GIF" : "Download video";
}

let downloadIcon: unknown;

/* ------------------------------ X's new app ------------------------------ */

// Three places, all built from X's own components:
//  - each photo and GIF gets a download button while it's hovered (like X's
//    "Edit image"): X's media item component is wrapped to add it;
//  - videos get "Download video" in the player's settings (gear) menu, where
//    X keeps a Premium-only item of its own;
//  - the Share menu (ShareMenuContent) gets an item that downloads them all,
//    replacing X's Premium-only "Download video".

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

/** A post's record in X's Relay store (IDs are base64 of "Tweet:<id>"). */
const tweetRef = (id: string) => ({ __id: btoa(`Tweet:${id}`) });

/** Rebuilds the legacy shape `downloads()` reads from a post's record in X's Relay store. */
function postFromStore(ref: any): Tweet | undefined {
    const id = ref?.__id;
    if (typeof id !== "string") return;
    const rec = readRecord(id, 6);
    if (!rec?.rest_id) return;
    // The same list X's media components index into: attachments with a type and an image.
    const media = (rec.media_entities2 ?? []).filter((m: any) => m?.type && m.media_url_https).map((m: any): Media => ({
        id_str: m.id_str ?? undefined,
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

/** One attachment of a post in the store, by position or by media ID. */
function storedMedia(ref: any, which: { index?: number; id?: string }) {
    const post = postFromStore(ref);
    const media = post?.extended_entities?.media ?? [];
    const index = which.id != null ? media.findIndex(m => m.id_str === which.id) : which.index ?? -1;
    const m = media[index];
    return post && m ? { media: m, download: mediaDownload(post, m, index, media.length) } : undefined;
}

const LAZY = Symbol.for("react.lazy");
const MEMO = Symbol.for("react.memo");
const FORWARD_REF = Symbol.for("react.forward_ref");
const FRAGMENT = Symbol.for("react.fragment");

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

/** One wrapper component per original, so React sees a stable type. */
function wrapper(cache: WeakMap<object, Function>, Original: object, make: (Original: any) => Function) {
    let Wrapped = cache.get(Original);
    if (!Wrapped) cache.set(Original, Wrapped = make(Original));
    return Wrapped;
}

/** False while React hydrates the server-rendered page (nothing may be added then), true after. */
function useHydrated() {
    const [hydrated, setHydrated] = useState(isHydrated);
    useEffect(() => {
        if (!hydrated) afterHydration(() => setHydrated(true));
    }, []);
    return hydrated;
}

/* Share menu: download all. */

const wrappedMenus = new WeakMap<object, Function>();

/**
 * ShareMenuContent (lazily loaded), plus a download item when the post has
 * media. X also passes the same props through a small wrapper component per
 * post; wrapping that one too is harmless (its output has no items, and it
 * creates the real menu through jsx, where this hook sees it).
 */
const wrapShareMenu = (Original: object) => wrapper(wrappedMenus, Original, Original => function VibeXShareMenu(props: Record<string, any>) {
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
        onClick: () => {
            props.onClose?.();
            void saveAll(files);
        },
        children: label(post!, files.length),
    }, "vibex-download");
    return createXElement(xweb.jsxRuntime!.Fragment, { children: [out, item] });
});

/* Photos and GIFs: a button on the media while it's hovered. */

/** X's Button (the one "Edit image" uses), looked up once in X's modules. */
const findXButton = lazyXExport("Button", (_fn, src) =>
    src.includes("focusableWhenDisabled") && src.includes("disableLayoutAnimation") && src.includes("leading"));
let XButton: Function | undefined;

/**
 * X's Button, once found. Looked up when the first button renders (after
 * hydration, so X's modules have loaded); until then, a plain button with
 * X's classes stands in.
 */
function useXButton() {
    const [button, setButton] = useState<Function | undefined>(() => XButton);
    useEffect(() => {
        if (button) return;
        void findXButton().then(found => {
            if (!found) return;
            XButton = found;
            setButton(() => found);
        });
    }, []);
    return button;
}

/** X's classes for its `blurredDark` small icon button, for when its Button isn't found. */
const FALLBACK_BUTTON = "group x-button transition-colors inline-flex items-center justify-center h-8 w-8 min-w-8 px-0 text-subtext1 bg-black-40 text-on-color backdrop-blur-lg hover:bg-black-50 active:bg-black-60";

const MEDIA_CSS = `
.vx-media-download {
    position: absolute;
    top: 12px;
    inset-inline-end: 12px;
    z-index: 10;
    opacity: 0;
    transition: opacity 150ms ease-out;
}
:hover > .vx-media-download,
.vx-media-download:focus-within,
.vx-media-download.vx-busy {
    opacity: 1;
}
@media (hover: none) {
    .vx-media-download { opacity: 1; }
}
.vx-media-download svg[data-icon="icon-download"] { width: 16px; height: 16px; }
`;

function MediaDownloadButton({ download }: { download: Download }) {
    const hydrated = useHydrated();
    const XButton = useXButton();
    const [progress, setProgress] = useState<number | null>(null);
    if (!hydrated) return null;

    const busy = progress !== null;
    const name = download.kind === "gif" ? "Download GIF" : "Download photo";
    const converting = busy && download.kind === "gif" && !!getPluginSetting(NAME, "gifAsGif");
    const onClick = (e: any) => {
        // The post itself opens on click; this stays a download.
        e.preventDefault();
        e.stopPropagation();
        if (busy) return;
        setProgress(0);
        save(download, setProgress)
            .catch(err => logger.error("Download failed", err))
            .finally(() => setProgress(null));
    };
    const icon = createXElement(DownloadIcon, { "aria-hidden": true });
    const text = converting ? `${Math.round(progress! * 100)}%` : undefined;
    const button = XButton
        ? createXElement(XButton, {
            "aria-label": name,
            leading: text ? undefined : icon,
            loading: busy && !converting,
            size: "sm",
            variant: "blurredDark",
            onClick,
            children: text,
        })
        : createXElement("button", {
            type: "button",
            "aria-label": name,
            className: FALLBACK_BUTTON,
            style: { borderRadius: 9999, minWidth: text ? 48 : undefined },
            onClick,
            children: text ?? icon,
        });
    return createXElement("div", {
        className: busy ? "vx-media-download vx-busy" : "vx-media-download",
        title: name,
        onClick: (e: any) => e.stopPropagation(),
        children: button,
    });
}

const wrappedItems = new WeakMap<object, Function>();

/**
 * X's media item (one per photo, GIF or video of a post; `index` picks it),
 * with the download button next to it. Its parent is positioned (X puts its
 * own "Edit image" button there the same way), and the wrapper always
 * returns the same shape so React never remounts the media.
 */
const wrapMediaItem = (Original: object) => wrapper(wrappedItems, Original, Original => function VibeXMediaItem(props: Record<string, any>) {
    let button = null;
    if (isEnabled(NAME) && !props.isHidden && !props.disabled) {
        const found = storedMedia(props.tweet, { index: props.index });
        // Videos have theirs in the player's settings menu.
        if (found?.download && found.media.type !== "video") button = createXElement(MediaDownloadButton, { download: found.download }, "vibex-download");
    }
    return createXElement(FRAGMENT, { children: [createXElement(Original, props, "media"), button] });
});

/* Videos: "Download video" in the player's settings menu. */

/** Files of videos whose players were given VibeX's download URL (see start). */
const playerDownloads = new Map<string, Download>();

/** The download for the video a player shows: `hostKey` is "<post id>:<media id>". */
function playerVideo(props: Record<string, any>): Download | undefined {
    const [postId, mediaId] = typeof props.hostKey === "string" ? props.hostKey.split(":") : [];
    let found;
    if (postId && mediaId) found = storedMedia(tweetRef(postId), { id: mediaId });
    else {
        // Players in quotes and embeds have no host key; their permalink says which media it is.
        const link = typeof props.mediaPermalink === "string" && props.mediaPermalink.match(/\/status\/(\d+)\/video\/(\d+)/);
        if (link) found = storedMedia(tweetRef(link[1]), { index: Number(link[2]) - 1 });
    }
    return found?.media.type === "video" ? found.download : undefined;
}

/** Copy of `el` with other children. */
const withChildren = (el: any, children: unknown) => createXElement(el.type, { ...el.props, children }, el.key);

/**
 * Copy of a rendered menu with `make(Item)` added to its list of items (the
 * first fragment whose children are menu items). Undefined if there's none.
 */
function appendMenuItem(node: any, make: (Item: unknown) => unknown, depth = 0): any {
    if (!node || typeof node !== "object" || !node.props || depth > 6) return;
    const kids = node.props.children;
    if (Array.isArray(kids)) {
        const Item = kids.find(k => typeof k?.props?.onClick === "function" && typeof k.props.className === "string")?.type;
        if (Item && node.type === FRAGMENT) return withChildren(node, [...kids, make(Item)]);
        for (let i = 0; i < kids.length; i++) {
            const out = appendMenuItem(kids[i], make, depth + 1);
            if (out) return withChildren(node, kids.map((k, j) => j === i ? out : k));
        }
    } else {
        const out = appendMenuItem(kids, make, depth + 1);
        if (out) return withChildren(node, out);
    }
}

const wrappedSettings = new WeakMap<object, Function>();

/** The player's settings menu: X's own download item (Premium only) replaced by VibeX's. */
const wrapPlayerSettings = (Original: object) => wrapper(wrappedSettings, Original, Original => function VibeXPlayerSettings(props: Record<string, any>) {
    const download = isEnabled(NAME) ? playerDownloads.get(props.downloadUrl) : undefined;
    // The menu renders as it would without a download URL; VibeX's item is added to it.
    const out = renderComponent(Original, download ? { ...props, downloadUrl: null } : props);
    if (!download) return out;
    return appendMenuItem(out, Item => createXElement(Item, {
        className: "whitespace-nowrap",
        onClick: () => { save(download).catch(e => logger.error("Download failed", e)); },
        children: "Download video",
    }, "vibex-download")) ?? out;
});

export default definePlugin({
    name: NAME,
    description: "Download buttons for photos and GIFs (shown on hover), in the video player's settings menu, and for all of a post's media in its Share menu. Saves the original quality, and GIFs as real .gif files.",
    authors: ["VibeX"],
    settings: {
        respectCreators: {
            type: "boolean",
            description: "Respect creators who turned off downloads for their media",
            default: true,
        },
        gifAsGif: {
            type: "boolean",
            description: "Save GIFs as .gif files. X stores GIFs as MP4 videos; VibeX converts them in your browser. Off: save X's MP4",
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

    start({ onStop, addStyle }) {
        if (isXWeb()) addStyle(MEDIA_CSS);
        onStop(addElementHook((type, props, key) => {
            if (!("downloadUrl" in props) && typeof props.index !== "number" && typeof props.getShareUrl !== "function") return;
            if (!isComponent(type)) return;

            // Share menu content.
            if (typeof props.getShareUrl === "function" && props.tweet && "photoUrl" in props && "downloadUrl" in props)
                return createXElement(wrapShareMenu(type), props, key);

            // A media item of a post: { index, tweet, layout, isHidden, withAttribution, ... }.
            if (typeof props.index === "number" && props.tweet && typeof props.layout === "string" && "withAttribution" in props)
                return createXElement(wrapMediaItem(type), props, key);

            if (!("downloadUrl" in props)) return;
            // A video player: give it VibeX's file as its download URL. It only reaches the settings menu.
            if (typeof props.hostKey === "string" || typeof props.mediaPermalink === "string") {
                if (!isEnabled(NAME)) return;
                const download = playerVideo(props);
                if (!download || props.downloadUrl === download.url) return;
                playerDownloads.set(download.url, download);
                return createXElement(type, { ...props, downloadUrl: download.url }, key);
            }
            // The player's settings menu: { downloadUrl, onOpenChange }.
            if (typeof props.onOpenChange === "function" && playerDownloads.has(props.downloadUrl))
                return createXElement(wrapPlayerSettings(type), props, key);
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
            onClick: () => { void saveAll(files); },
        }];
    },
});
