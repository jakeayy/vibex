// VibeX's .tsx compiles against this module, which forwards to X's own
// react/jsx-runtime. It's resolved on first render, when X's React is loaded.
import { find, filters } from "..";
import { xweb } from "../../xweb";

export type { JSX } from "react/jsx-runtime";

let runtime: any;
// In the new app, use the runtime from before VibeX's element hooks wrapped
// it, so VibeX's own elements skip the hooks.
const rt = () => (runtime ??= xweb.jsxRuntime ?? find(filters.byProps("jsx", "jsxs", "Fragment")));

export const Fragment = Symbol.for("react.fragment");

export function jsx(type: any, props: any, key?: any) {
    return rt().jsx(type, props, key);
}

export function jsxs(type: any, props: any, key?: any) {
    return rt().jsxs(type, props, key);
}
