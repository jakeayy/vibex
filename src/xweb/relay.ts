// GraphQL data in x-web. Every response X receives, whether fetched by the
// page or streamed in with the server-rendered HTML, is normalized into
// X's Relay store through one function on the Relay environment. Handlers
// registered here see (and may edit) each response's `data` right before
// that, so whatever they remove never reaches X's components.
//
// Except for streamed responses (`info.ssr`): X's server already rendered
// that data into the page, and React must hydrate it unchanged. Handlers
// leave those alone and fix the store afterwards (see afterHydration and
// timeline.ts).
import { Logger } from "../utils/logger";
import { addInterceptor } from "../utils/network";
import { isHydrated, onRouter, xContext, xweb } from ".";

const logger = new Logger("Relay", "#22d3ee");

export interface PayloadInfo {
    /** Streamed in with the server-rendered page: don't change what it renders until hydration is done. */
    ssr: boolean;
    /** The operation's variables (e.g. `focalTweetId` for TweetDetail). */
    variables: Record<string, unknown>;
}

/** Sees a GraphQL response's `data`; `operation` is the query name (e.g. "HomeTimeline"). Edit in place. */
export type PayloadHandler = (data: any, operation: string, info: PayloadInfo) => void;

const handlers = new Set<PayloadHandler>();
const HOOKED = Symbol("vibex.relayHooked");

/** Operations the page fetched itself (the rest of what it gets during the first load is streamed). */
const fetched = new Set<string>();

export function addPayloadHandler(fn: PayloadHandler) {
    handlers.add(fn);
    return () => { handlers.delete(fn); };
}

function hookEnvironment(env: any) {
    if (!env || env[HOOKED] || typeof env._normalizeResponse !== "function") return;
    env[HOOKED] = true;
    const normalize = env._normalizeResponse;
    // Relay reads this per operation, so replacing it covers every later response.
    env._normalizeResponse = function (this: unknown, response: any, selector: any, ...rest: unknown[]) {
        const data = response?.data;
        if (data && typeof data === "object" && handlers.size) {
            const operation = String(selector?.node?.name ?? "");
            const info: PayloadInfo = { ssr: !fetched.has(operation) && !isHydrated(), variables: selector?.variables ?? {} };
            for (const fn of handlers) {
                try { fn(data, operation, info); } catch (e) { logger.error(`Payload handler failed on ${operation}`, e); }
            }
        }
        return normalize.call(this, response, selector, ...rest);
    };
    xweb.status.relay = true;
    logger.info("Hooked the Relay environment");
}

export function initRelay() {
    // GraphQL requests are /graphql/<query id>/<operation name>.
    addInterceptor(({ url }) => {
        const op = /\/graphql\/[\w-]+\/(\w+)$/.exec(url.pathname)?.[1];
        if (op) fetched.add(op);
    });
    onRouter(router => {
        hookEnvironment(router.options.context.relayEnvironment);
        // X may swap its context (account switch); hook whatever environment comes next.
        const update = router.update;
        if (typeof update === "function") {
            router.update = function (this: unknown, ...args: unknown[]) {
                const out = update.apply(this, args as any);
                try { hookEnvironment(xContext()?.relayEnvironment); } catch { /* keep X running */ }
                return out;
            };
        }
    });
}

/* ---------------------------------- the store --------------------------------- */

/** Applies `updater` to X's Relay store as a local update (components re-render). */
export function updateStore(updater: (store: any) => void) {
    const env = xContext()?.relayEnvironment;
    if (!env?.commitUpdate) return false;
    try {
        env.commitUpdate(updater);
        return true;
    } catch (e) {
        logger.error("Store update failed", e);
        return false;
    }
}

/** IDs of every record in X's Relay store. */
export function recordIDs(): string[] {
    return xContext()?.relayEnvironment?.getStore?.()?.getSource?.()?.getRecordIDs?.() ?? [];
}

/**
 * Reads a record from X's Relay store and follows its links, giving plain
 * nested objects like the original GraphQL response (as far as the store
 * has the fields). For data X's components get through masked fragments.
 */
export function readRecord(dataID: string, depth = 4): any {
    const source = xContext()?.relayEnvironment?.getStore?.()?.getSource?.();
    if (!source) return;
    const seen = new Map<string, any>();
    const read = (id: string, d: number): any => {
        if (seen.has(id)) return seen.get(id);
        const record = source.get(id);
        if (!record) return record;
        const out: Record<string, any> = {};
        seen.set(id, out);
        for (const [key, value] of Object.entries<any>(record)) {
            // Fields with arguments are stored as `name(arg:value)`.
            const name = key.replace(/\(.*$/, "");
            if (value && typeof value === "object" && d > 0) {
                if (typeof value.__ref === "string") out[name] = read(value.__ref, d - 1);
                else if (Array.isArray(value.__refs)) out[name] = value.__refs.map((r: string | null) => (r ? read(r, d - 1) : r));
                else out[name] = value;
            } else {
                out[name] = value;
            }
        }
        return out;
    };
    return read(dataID, depth);
}
