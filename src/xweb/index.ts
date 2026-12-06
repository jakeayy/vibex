// Hooks into X's new web app ("x-web"). X now serves most pages from a new
// app built with TanStack Start, Relay and React 19, shipped as native ES
// modules; only paths it doesn't know (404s, a few leftovers) still load the
// legacy webpack app that the patches in src/webpack target.
//
// ES modules can't be patched at the source: there is no chunk array to hook,
// and x.com's CSP allows neither eval nor blob: scripts. So VibeX attaches to
// x-web at runtime instead, catching X's own objects as they're created:
//
//  - React and its JSX runtime: X's bundle wraps them as CommonJS modules that
//    assign their exports one by one (`exports.jsxs = ...`). A setter on
//    Object.prototype sees the first such assignment and hands over the
//    exports object.
//  - The router: TanStack Router publishes itself as `self.__TSR_ROUTER__`
//    while X boots. Its context holds the Relay environment, feature
//    switches, i18n and the rest of X's app state.
//  - `__INITIAL_DATA__`: X's bootstrap data (feature switches, viewer).
//
// Everything here runs at document-start, before X's first script.
import { Logger } from "../utils/logger";

const logger = new Logger("XWeb", "#22d3ee");

export interface JsxRuntime {
    Fragment: symbol;
    jsx(type: unknown, props: Record<string, any>, key?: unknown): unknown;
    jsxs(type: unknown, props: Record<string, any>, key?: unknown): unknown;
}

/** The parts of X's router context VibeX uses (see `xweb.router.options.context`). */
export interface XWebContext {
    relayEnvironment: any;
    featureSwitches: any;
    featureSwitchState: { overrides: Record<string, unknown>; payload?: { features?: Record<string, unknown> }; setOverride(name: string, value: unknown): void };
    i18n: any;
    queryClient: any;
    viewerId?: string;
    viewerScreenName?: string;
    [key: string]: unknown;
}

export interface XWebRouter {
    options: { context: XWebContext; [key: string]: any };
    routeTree: any;
    routesById: Record<string, any>;
    state: { location: { pathname: string; search: unknown }; [key: string]: any };
    navigate(opts: { to: string; replace?: boolean }): Promise<void>;
    buildRouteTree(): unknown;
    setRoutes(routes: unknown): void;
    subscribe(event: string, fn: (e: any) => void): () => void;
    update(opts: Record<string, unknown>): void;
    [key: string]: any;
}

export const xweb = {
    /** React's exports (useState, createElement, ...) as X's bundle defined them. */
    react: undefined as any,
    /** X's JSX runtime, with the original (unhooked) functions. */
    jsxRuntime: undefined as JsxRuntime | undefined,
    router: undefined as XWebRouter | undefined,
    initialData: undefined as any,
    /** Which of X's internals VibeX got hold of (shown on the About page). */
    status: { react: false, jsx: false, router: false, relay: false, switches: false },
};

/**
 * True on pages served by X's new app. Its server-rendered <html> carries
 * `data-app-version` (the legacy app's doesn't), which is there from
 * document-start on, before any of X's scripts have run.
 */
export function isXWeb() {
    return !!(xweb.initialData || xweb.router)
        || !!document.documentElement?.hasAttribute("data-app-version")
        || !!document.querySelector?.('script[type="module"][src*="/x-web/"], link[rel="modulepreload"][href*="/x-web/"]');
}

/* --------------------------------- listeners -------------------------------- */

type Callback<T> = (value: T) => void;

function signal<T>(get: () => T | undefined) {
    const fns: Callback<T>[] = [];
    return {
        /** Runs `fn` once the value is known (immediately if it already is). */
        on(fn: Callback<T>) {
            const v = get();
            if (v !== undefined) run(fn, v);
            else fns.push(fn);
        },
        emit(v: T) {
            fns.splice(0).forEach(fn => run(fn, v));
        },
    };
}

function run<T>(fn: Callback<T>, v: T) {
    try { fn(v); } catch (e) { logger.error(e); }
}

const routerSignal = signal(() => xweb.router);
const reactSignal = signal(() => xweb.react);
const jsxSignal = signal(() => xweb.jsxRuntime);
const initialDataSignal = signal(() => xweb.initialData);

export const onRouter = routerSignal.on;
export const onReact = reactSignal.on;
export const onJsxRuntime = jsxSignal.on;
export const onInitialData = initialDataSignal.on;

/** X's router context (Relay environment, feature switches, i18n, ...). */
export const xContext = (): XWebContext | undefined => xweb.router?.options?.context;

/* ----------------------------------- traps ---------------------------------- */

const traps: (() => void)[] = [];

/**
 * Catches the first object that gets `key` assigned as a plain property
 * (`obj.key = value`) through a setter on Object.prototype. The value lands
 * on the object as a normal property; `check` decides whether it's the one
 * we're after (otherwise the trap stays for the next assignment).
 */
function trapAssignment(key: string, check: (target: any, value: any) => boolean, capture: (target: any) => void) {
    const proto = Object.prototype as any;
    if (Object.getOwnPropertyDescriptor(proto, key)) return;
    const remove = () => {
        if (Object.getOwnPropertyDescriptor(proto, key)?.set === set) delete proto[key];
    };
    function set(this: any, value: unknown) {
        Object.defineProperty(this, key, { value, writable: true, enumerable: true, configurable: true });
        let ok = false;
        try { ok = check(this, value); } catch { /* not ours */ }
        if (!ok) return;
        remove();
        try { capture(this); } catch (e) { logger.error(`Capturing ${key} failed`, e); }
    }
    // Non-enumerable, so for...in loops and spreads never see it.
    Object.defineProperty(proto, key, { set, configurable: true, enumerable: false });
    traps.push(remove);
}

/** Catches a global X assigns (`window.key = value`), keeping it readable and deletable. */
function trapGlobal(key: string, capture: (value: any) => void) {
    let value: unknown;
    Object.defineProperty(window, key, {
        configurable: true,
        enumerable: true,
        get: () => value,
        set(v) {
            value = v;
            try { capture(v); } catch (e) { logger.error(`Capturing ${key} failed`, e); }
        },
    });
}

export function initXWeb() {
    // React 19's main module; the internals key is assigned once, by React itself.
    trapAssignment(
        "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE",
        target => typeof target.Fragment === "symbol" && "Children" in target,
        target => {
            if (!isXWeb()) return;
            xweb.react = target;
            xweb.status.react = true;
            logger.info("Captured React");
            reactSignal.emit(target);
        },
    );
    // react/jsx-runtime: `exports.Fragment = ..., exports.jsx = fn, exports.jsxs = fn`.
    trapAssignment(
        "jsxs",
        (target, value) => typeof value === "function" && typeof target.jsx === "function" && target.Fragment === Symbol.for("react.fragment"),
        target => {
            if (!isXWeb()) return;
            xweb.jsxRuntime = { Fragment: target.Fragment, jsx: target.jsx, jsxs: target.jsxs };
            xweb.status.jsx = true;
            logger.info("Captured the JSX runtime");
            jsxSignal.emit(xweb.jsxRuntime);
            hookJsx(target);
        },
    );
    trapGlobal("__INITIAL_DATA__", data => {
        if (!data || typeof data !== "object" || xweb.initialData) return;
        xweb.initialData = data;
        initialDataSignal.emit(data);
    });
    // X deletes this global once it has booted; the setter has fired by then.
    trapGlobal("__TSR_ROUTER__", router => {
        if (!router?.routesById || !router.options?.context || xweb.router) return;
        xweb.router = router;
        xweb.status.router = true;
        logger.info("Captured the router");
        routerSignal.emit(router);
    });

    // Traps that never fired (e.g. on the legacy app) go once the page has loaded.
    addEventListener("load", () => traps.splice(0).forEach(fn => fn()), { once: true });
}

/* ------------------------------------ jsx ----------------------------------- */

/**
 * Sees every element X creates, before React does. Return a replacement
 * element (or null to render nothing), or undefined to keep X's.
 *
 * Hooks run on every element X renders, so they must bail out fast: check a
 * prop that's specific to the target first.
 */
export type ElementHook = (type: any, props: Record<string, any>, key: unknown) => unknown;

const elementHooks: ElementHook[] = [];

export function addElementHook(hook: ElementHook) {
    elementHooks.push(hook);
    return () => {
        const i = elementHooks.indexOf(hook);
        if (i >= 0) elementHooks.splice(i, 1);
    };
}

/** Creates an element with X's JSX runtime without going through the hooks. */
export function createXElement(type: unknown, props: Record<string, any>, key?: unknown) {
    const rt = xweb.jsxRuntime!;
    return (Array.isArray(props.children) ? rt.jsxs : rt.jsx)(type, props, key);
}

/** Replaces the runtime's jsx/jsxs: X calls them as `(0,rt.jsx)(...)`, so it sees the new ones. */
function hookJsx(target: any) {
    const wrap = (create: JsxRuntime["jsx"]) => function (type: unknown, props: Record<string, any>, key?: unknown) {
        for (let i = 0; i < elementHooks.length; i++) {
            let out: unknown;
            try {
                out = elementHooks[i](type, props, key);
            } catch (e) {
                logger.error("Element hook failed", e);
                continue;
            }
            if (out !== undefined) return out;
        }
        return create(type, props, key);
    };
    target.jsx = wrap(target.jsx);
    target.jsxs = wrap(target.jsxs);
}

/* --------------------------------- hydration -------------------------------- */

/**
 * X renders pages on its server and React then "hydrates" that HTML. While
 * it does, the data React renders must match what the server rendered, or
 * React throws the HTML away and X reports the mismatch as an error. So
 * changes to data the server already rendered wait for this.
 */
let hydrated = false;
const afterHydrationQueue: (() => void)[] = [];
let polling = false;

/** True once the page's server-rendered HTML has been fully hydrated. */
export const isHydrated = () => hydrated || (hydrated = checkHydrated());

function checkHydrated() {
    if (document.readyState !== "complete") return false;
    const key = Object.keys(document).find(k => k.startsWith("__reactContainer$"));
    const root = key && (document as any)[key]?.stateNode?.current;
    if (!root) return false;
    if (root.memoizedState?.isDehydrated) return false;
    // A Suspense boundary (tag 13) still holding server HTML has `dehydrated` state.
    const stack = [root];
    let budget = 200_000;
    while (stack.length && budget--) {
        const f = stack.pop();
        if (f.tag === 13 && f.memoizedState?.dehydrated) return false;
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
    }
    return true;
}

/** Runs `fn` once React has hydrated the server-rendered page (right away if it has). */
export function afterHydration(fn: () => void) {
    if (isHydrated()) return run(fn, undefined);
    afterHydrationQueue.push(fn);
    if (polling) return;
    polling = true;
    const started = Date.now();
    const tick = () => {
        // Give up waiting after a minute: by then a boundary that's still
        // dehydrated is never going to hydrate (it's offscreen or broken).
        if (checkHydrated() || Date.now() - started > 60_000) {
            hydrated = true;
            polling = false;
            afterHydrationQueue.splice(0).forEach(f => run(f, undefined));
        } else {
            setTimeout(tick, 150);
        }
    };
    setTimeout(tick, 50);
}

/* ---------------------------------- router ---------------------------------- */

/**
 * Where X's router is (or is going): its history updates before the
 * browser's URL does, and route data loads in between.
 */
export function currentLocation(): { pathname: string; search: string } {
    const l = xweb.router?.history?.location;
    return { pathname: l?.pathname ?? location.pathname, search: l?.search ?? location.search };
}

/** In-app navigation through X's router. */
export function navigateXWeb(to: string) {
    const router = xweb.router;
    if (!router) return false;
    router.navigate({ to }).catch(e => logger.error(`Navigation to ${to} failed`, e));
    return true;
}
