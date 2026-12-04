// Adds VibeX's own pages to x-web's router. Routes are built with X's own
// TanStack Route class (taken from an existing route) and attached to the
// root, so they render in X's app shell like any page of its own.
//
// These routes only exist in the browser: a hard reload of such a URL goes
// to X's server, which doesn't know it and serves the legacy app instead.
import type { ComponentType } from "@vibex/react";
import { useSyncExternalStore } from "@vibex/react";
import { Logger } from "../utils/logger";
import { currentLocation, onRouter, xweb } from ".";

const logger = new Logger("Routes", "#22d3ee");

/**
 * Adds a route under the root; `path` is relative ("settings/vibex/$").
 * `options` are TanStack route options (staticData, head, ...).
 */
export function addRoute(path: string, component: ComponentType<any>, options: Record<string, unknown> = {}) {
    onRouter(router => {
        const root = router.routeTree;
        const children = root?.children;
        const all = Array.isArray(children) ? children : Object.values(children ?? {});
        const Route = all.find((r: any) => r && r.constructor !== root.constructor)?.constructor;
        if (!Route) return logger.warn(`Can't add ${path}: no route to copy the Route class from`);
        try {
            const route = new Route({ ...options, getParentRoute: () => root, path, component });
            if (Array.isArray(children)) children.push(route);
            else children[path] = route;
            router.setRoutes(router.buildRouteTree());
        } catch (e) {
            logger.error(`Couldn't add route ${path}`, e);
        }
    });
}

const subscribePath = (fn: () => void) => xweb.router?.history?.subscribe?.(fn) ?? (() => {});
// The router's history, not window.location: it notifies before the browser's
// URL is updated (it batches pushState).
const getPath = (): string => currentLocation().pathname;

/** The current path, re-rendering on every x-web navigation. */
export function usePathname() {
    return useSyncExternalStore(subscribePath, getPath);
}
