// X's interface text in x-web. Every string goes through i18next and its ICU
// message formatter (`i18n.services.i18nFormat.parse(message, values, lng, ...)`),
// so rewriting messages there changes the text wherever X shows it.
//
// The catch is hydration: the server already rendered the page's text, and
// React must hydrate it unchanged. So rewrites start once hydration is done.
// Text rendered before then is rewritten in the DOM at that point; X's
// components don't re-render on their own (their translations are memoized).
import { Logger } from "../utils/logger";
import { afterHydration, onRouter, xContext } from ".";

const logger = new Logger("I18n", "#22d3ee");

/** Rewrites a piece of literal message text (never ICU syntax or argument names). */
export type TextTransform = (text: string) => string;

interface Transform { fn: TextTransform; lang: RegExp }

const transforms: Transform[] = [];
const cache = new Map<string, string>();

/** Strings X rendered before rewrites could start: what it showed -> what it should show. */
const shownBefore = new Map<string, string>();
let live = false;
let hooked = false;
let waiting = false;

/**
 * Applies `fn` to the literal text of X's messages in languages matching `lang`.
 * Text already on screen at hydration is rewritten once; transforms added
 * after that only affect text rendered from then on.
 */
export function addTextTransform(fn: TextTransform, lang = /^en\b/) {
    const t = { fn, lang };
    transforms.push(t);
    cache.clear();
    onRouter(hookI18n);
    return () => {
        const i = transforms.indexOf(t);
        if (i >= 0) transforms.splice(i, 1);
        cache.clear();
    };
}

function transform(message: string, lng: string) {
    const key = `${lng}\0${message}`;
    let out = cache.get(key);
    if (out === undefined) {
        out = message;
        for (const t of transforms) if (t.lang.test(lng)) out = mapIcuText(out, t.fn);
        cache.set(key, out);
    }
    return out;
}

function hookI18n() {
    if (hooked) return;
    const i18n = xContext()?.i18n;
    const format = i18n?.services?.i18nFormat ?? i18n?.translator?.i18nFormat;
    if (typeof format?.parse !== "function") {
        // Not initialized yet: i18next emits this once it is.
        if (typeof i18n?.on === "function") {
            if (!waiting) i18n.on("initialized", () => hookI18n());
            waiting = true;
        }
        else logger.warn("X's i18n formatter not found; text can't be changed");
        return;
    }
    hooked = true;
    const parse = format.parse;
    format.parse = function (this: unknown, message: unknown, values: unknown, lng: unknown, ...rest: unknown[]) {
        if (typeof message !== "string" || typeof lng !== "string" || !transforms.length) {
            return parse.call(this, message, values, lng, ...rest);
        }
        const changed = transform(message, lng);
        if (changed === message) return parse.call(this, message, values, lng, ...rest);
        if (live) return parse.call(this, changed, values, lng, ...rest);
        // Hydrating: render what the server did, and remember what to swap in later.
        const shown = parse.call(this, message, values, lng, ...rest);
        if (typeof shown === "string") {
            try {
                const want = parse.call(this, changed, values, lng, ...rest);
                if (typeof want === "string" && want !== shown) shownBefore.set(shown, want);
            } catch { /* keep X's */ }
        }
        return shown;
    };
    logger.info("Hooked X's message formatter");
    afterHydration(() => {
        live = true;
        rewriteDom();
    });
}

/** User-written text (posts, bios, names) X renders; never rewritten. */
const USER_TEXT = '[dir="auto"][lang], [contenteditable], input, textarea';
const ATTRIBUTES = ["aria-label", "placeholder", "title", "data-label"];

/** Swaps the text X rendered during hydration for the rewritten text. */
function rewriteDom() {
    if (!shownBefore.size) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (shownBefore.has((n as Text).data)) nodes.push(n as Text);
    }
    let count = 0;
    for (const n of nodes) {
        if (n.parentElement?.closest(USER_TEXT)) continue;
        n.data = shownBefore.get(n.data)!;
        count++;
    }
    for (const attr of ATTRIBUTES) {
        for (const el of document.body.querySelectorAll(`[${attr}]`)) {
            const want = shownBefore.get(el.getAttribute(attr)!);
            if (want !== undefined && !el.closest(USER_TEXT)) {
                el.setAttribute(attr, want);
                count++;
            }
        }
    }
    shownBefore.clear();
    logger.debug(`Rewrote ${count} strings rendered during hydration`);
}

/* --------------------------------- ICU syntax -------------------------------- */

/**
 * Applies `fn` to the literal text of an ICU message, leaving its syntax
 * alone: argument names, plural/select keywords and keys, number/date
 * styles, and 'quoted' sections. `{count, plural, one {# post} other {# posts}}`
 * hands `fn` the "# post" and "# posts" bodies only.
 */
export function mapIcuText(src: string, fn: TextTransform): string {
    let i = 0;
    let out = "";

    // Message text up to an unmatched `}` (not consumed) or the end.
    const message = (nested: boolean) => {
        let buf = "";
        const flush = () => {
            if (buf) out += fn(buf);
            buf = "";
        };
        while (i < src.length) {
            const c = src[i];
            if (c === "'" && src[i + 1] === "'") {
                buf += "''";
                i += 2;
            } else if (c === "'" && /[{}#|]/.test(src[i + 1] ?? "")) {
                // Quoted literal: copied as-is up to the closing quote.
                flush();
                const end = src.indexOf("'", i + 1);
                const stop = end < 0 ? src.length : end + 1;
                out += src.slice(i, stop);
                i = stop;
            } else if (c === "{") {
                flush();
                argument();
            } else if (c === "}" && nested) {
                break;
            } else {
                buf += c;
                i++;
            }
        }
        flush();
    };

    const take = (re: RegExp) => {
        const m = re.exec(src.slice(i))?.[0] ?? "";
        out += m;
        i += m.length;
        return m;
    };

    // `{name}`, `{name, type}`, `{name, type, style}` or `{name, plural|select, key {message} ...}`.
    const argument = () => {
        out += "{";
        i++;
        take(/^[^,}]*/);
        if (src[i] === ",") {
            out += ",";
            i++;
            const type = take(/^[^,}]*/).trim();
            if (src[i] === ",") {
                out += ",";
                i++;
                if (/^(plural|select|selectordinal)$/.test(type)) {
                    while (i < src.length && src[i] !== "}") {
                        take(/^[^{}]*/);
                        if (src[i] === "{") {
                            out += "{";
                            i++;
                            message(true);
                            if (src[i] === "}") {
                                out += "}";
                                i++;
                            }
                        }
                    }
                } else {
                    // A style (`{n, number, ::currency/USD}`): copied to the matching brace.
                    let depth = 0;
                    while (i < src.length && !(src[i] === "}" && depth === 0)) {
                        if (src[i] === "{") depth++;
                        else if (src[i] === "}") depth--;
                        out += src[i++];
                    }
                }
            }
        }
        if (src[i] === "}") {
            out += "}";
            i++;
        }
    };

    message(false);
    return out;
}
