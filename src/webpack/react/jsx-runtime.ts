// JSX runtime shim: esbuild compiles VibeX's .tsx against this module, which
// forwards to X's own react/jsx-runtime (captured in the new app, found
// through webpack in the legacy one). Nothing here runs until a component
// actually renders, by which point X's React is loaded.
import { find, filters } from "..";
import { xweb } from "../../xweb";

export type { JSX } from "react/jsx-runtime";

let runtime: any;
// In the new app this is the runtime as captured, before VibeX's element
// hooks wrapped it: VibeX's own elements don't go through the hooks.
const rt = () => (runtime ??= xweb.jsxRuntime ?? find(filters.byProps("jsx", "jsxs", "Fragment")));

export const Fragment = Symbol.for("react.fragment");

export function jsx(type: any, props: any, key?: any) {
    return rt().jsx(type, props, key);
}

export function jsxs(type: any, props: any, key?: any) {
    return rt().jsxs(type, props, key);
}
