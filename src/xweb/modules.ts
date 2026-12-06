// Finds X's functions in x-web's ES modules. There is no module registry, but
// re-importing a module's URL returns the instance X already loaded, so VibeX
// imports X's modules and tests their exports.
//
// Only modules X has already run are imported; importing others would run
// them early. Sentry's debug ID table lists them: each chunk adds its URL as
// it runs.
import { Logger } from "../utils/logger";

const logger = new Logger("XWebModules", "#22d3ee");

const ASSET = /(https:\/\/abs\.twimg\.com\/x-web\/x-web\/assets\/[^\s:]+\.js)/;

/** URLs of the x-web modules that have run in this page. */
function loadedModules(): string[] {
    const urls = new Set<string>();
    const ids = (globalThis as any)._sentryDebugIds;
    if (ids && typeof ids === "object") {
        // Keys are a stack line naming the module: "Error\n    at <url>:1:1".
        for (const key of Object.keys(ids)) {
            const url = ASSET.exec(key)?.[1];
            if (url) urls.add(url);
        }
    }
    // X's entry modules have always run.
    document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]').forEach(s => {
        if (ASSET.test(s.src)) urls.add(s.src);
    });
    return [...urls];
}

const source = (fn: Function) => {
    try { return Function.prototype.toString.call(fn); } catch { return ""; }
};

/**
 * The first function exported by one of X's loaded modules that passes
 * `test` (given the function and its source). Undefined if none does.
 */
export async function findXExport(test: (fn: Function, src: string) => boolean): Promise<Function | undefined> {
    for (const url of loadedModules()) {
        let ns: Record<string, unknown>;
        try {
            ns = await import(/* @vite-ignore */ url);
        } catch (e) {
            logger.debug(`Couldn't import ${url}`, e);
            continue;
        }
        for (const value of Object.values(ns)) {
            if (typeof value !== "function") continue;
            try {
                if (test(value, source(value))) return value;
            } catch { /* not it */ }
        }
    }
    return undefined;
}

/**
 * Finds a function once and keeps it; a failed search is retried after
 * `retryAfter` ms (X may not have loaded the module yet).
 */
export function lazyXExport(name: string, test: (fn: Function, src: string) => boolean, retryAfter = 30_000) {
    let found: Function | undefined;
    let pending: Promise<Function | undefined> | undefined;
    let failedAt = 0;
    return (): Promise<Function | undefined> => {
        if (found) return Promise.resolve(found);
        if (pending) return pending;
        if (failedAt && Date.now() - failedAt < retryAfter) return Promise.resolve(undefined);
        pending = findXExport(test).then(fn => {
            pending = undefined;
            if (fn) {
                found = fn;
                logger.info(`Found X's ${name}`);
            } else {
                failedAt = Date.now();
                logger.warn(`Couldn't find X's ${name}`);
            }
            return fn;
        });
        return pending;
    };
}
