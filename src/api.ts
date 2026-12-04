import * as webpack from "./webpack";
import { plugins } from "./plugins/manager";
import { definePlugin } from "./plugins/types";
import { navigate } from "./utils/router";
import { addElementHook, isXWeb, xContext, xweb as xwebState } from "./xweb";
import { addPayloadHandler, readRecord } from "./xweb/relay";
import { filterTimelines, readPost } from "./xweb/timeline";

/** Exposed as `window.VibeX`; also the target of `$self` in webpack patches. */
export const VibeX = {
    version: VIBEX_VERSION,
    plugins,
    /** The legacy app's webpack (unused on pages served by X's new app). */
    webpack,
    /** X's new app: captured internals and VibeX's hooks into them. */
    xweb: {
        state: xwebState,
        isXWeb,
        context: xContext,
        addPayloadHandler,
        addElementHook,
        readRecord,
        filterTimelines,
        readPost,
    },
    definePlugin,
    navigate,
};
