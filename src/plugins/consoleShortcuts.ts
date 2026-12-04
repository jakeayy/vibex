import * as webpack from "../webpack";
import { xContext, xweb } from "../xweb";
import { findXExport } from "../xweb/modules";
import { readRecord, recordIDs } from "../xweb/relay";
import { defaultSwitches, serverSwitches } from "../xweb/switches";
import { definePlugin } from "./types";

export default definePlugin({
    name: "ConsoleShortcuts",
    description: "Adds a `vx` object to the DevTools console with helpers for poking at X's internals (webpack in the legacy app, `vx.xweb` in the new one).",
    authors: ["VibeX"],
    start({ logger }) {
        (window as any).vx = {
            get wreq() { return webpack.wreq; },
            find: webpack.find,
            findAll: (filter: webpack.Filter) => webpack.find(filter, true),
            findByProps: webpack.findByProps,
            findByCode: webpack.findByCode,
            searchModules: webpack.searchModules,
            /** Source of a module factory by id. */
            source: (id: string | number) => webpack.wreq?.m[id]?.toString(),
            filters: webpack.filters,
            /** X's new app (x-web): its router, app context, Relay store and modules. */
            xweb: {
                get router() { return xweb.router; },
                get context() { return xContext(); },
                get relay() { return xContext()?.relayEnvironment; },
                get i18n() { return xContext()?.i18n; },
                get switches() { return { server: serverSwitches, defaults: defaultSwitches, current: xContext()?.featureSwitches }; },
                /** IDs of every record in the Relay store. */
                recordIDs,
                /** A store record with its links followed: vx.xweb.readRecord(btoa("Tweet:123")). */
                readRecord,
                /** First function exported by X's loaded modules whose source matches: vx.xweb.findExport(/blocks\/create/). */
                findExport: (match: RegExp | ((fn: Function, src: string) => boolean)) =>
                    findXExport(typeof match === "function" ? match : (_fn, src) => match.test(src)),
            },
        };
        logger.info("`vx` is available in the console");
    },
    stop() {
        delete (window as any).vx;
    },
});
