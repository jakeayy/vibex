// Feature switches in x-web. X reads every switch through one FeatureSwitches
// class (getValue, and getValueWithoutImpression for reads it doesn't log).
// Its prototype is patched to send each read through VibeX's resolvers
// (core/featureSwitches), the same ones the legacy app's patch calls.
//
// Resolvers apply only once React has hydrated the server-rendered page:
// switches decide what X renders, and the server rendered the page with its
// own values. Hydrating with different ones makes React throw the page away
// (and X report it). Once hydration is done, X's own override mechanism
// re-renders everything that reads switches, now through the resolvers.
import { resolve } from "../core/featureSwitches";
import { Logger } from "../utils/logger";
import { addElementHook, afterHydration, onInitialData, onRouter, xContext, xweb } from ".";

const logger = new Logger("FeatureSwitches", "#22d3ee");
const HOOKED = Symbol("vibex.switchesHooked");

/** Switch values for this account as X sent them, before any resolver. */
export let serverSwitches: Record<string, unknown> = {};
/** X's built-in defaults for every switch it knows (seen on its FeatureSwitches provider). */
export let defaultSwitches: Record<string, unknown> = {};

function resolveValue(name: string, value: unknown) {
    const out = resolve(name, value === undefined ? undefined : { value });
    return out?.value;
}

/** Resolvers apply (set after hydration). */
let live = false;
/** X's FeatureSwitches provider's setOverride: updates its state, re-rendering every reader. */
let setOverride: ((name: string, value: unknown) => void) | undefined;

/**
 * Re-renders everything X built from switches, so resolver changes show.
 * Clears an override that doesn't exist: X then rebuilds its switches from
 * the same overrides, and its provider re-renders with them.
 */
export function refreshSwitches() {
    if (!live || !setOverride) return false;
    try {
        setOverride("vibex_refresh", undefined);
        return true;
    } catch (e) {
        logger.error("Refreshing switches failed", e);
        return false;
    }
}

function hookClass(instance: any) {
    const proto = instance && Object.getPrototypeOf(instance);
    if (!proto || proto[HOOKED] || typeof proto.getValue !== "function") return;
    proto[HOOKED] = true;
    for (const method of ["getValue", "getValueWithoutImpression"] as const) {
        const original = proto[method];
        if (typeof original !== "function") continue;
        proto[method] = function (this: unknown, name: string, fallback?: unknown) {
            const server = original.call(this, name, undefined);
            const value = live ? resolveValue(name, server) : server;
            return value === undefined ? fallback : value;
        };
    }
    xweb.status.switches = true;
    logger.info("Hooked X's FeatureSwitches class");
}

export function initSwitches() {
    onInitialData(data => {
        const features = data?.featureSwitchPayload?.features;
        if (features && typeof features === "object") serverSwitches = { ...features };
    });
    onRouter(router => {
        hookClass(xContext()?.featureSwitches);
        afterHydration(() => {
            live = true;
            // X builds a new FeatureSwitches on each override; same class, already hooked.
            hookClass(router.options.context.featureSwitches);
            if (!refreshSwitches()) logger.warn("Can't re-render X with VibeX's switch values");
        });
    });
    // X's FeatureSwitches provider gets the full table of defaults, and its
    // setOverride, as props.
    addElementHook((_type, props) => {
        if (props.defaults && props.keysRead && typeof props.setOverride === "function" && typeof props.defaults === "object") {
            defaultSwitches = props.defaults;
            setOverride = props.setOverride;
        }
        return undefined;
    });
}
