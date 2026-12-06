import { VibeX } from "./api";
import { initExtensionBridge } from "./core/extensionBridge";
import { builtinPlugins } from "./plugins";
import { registerPlugin, startAll, startEarlyPlugins } from "./plugins/manager";
import { onReady } from "./utils/dom";
import { Logger } from "./utils/logger";
import { initRouter } from "./utils/router";
import { initWebpack } from "./webpack";
import { initXWeb } from "./xweb";
import { initRelay } from "./xweb/relay";
import { initSwitches } from "./xweb/switches";

const logger = new Logger("Core");

if (window.top !== window) {
    // X embeds same-origin iframes; the mod only belongs in the top frame.
} else if ((window as any).VibeX) {
    logger.warn("VibeX is already loaded, skipping");
} else {
    window.VibeX = VibeX;

    // Order matters: plugins register their patches before the webpack hook
    // goes in, and all hooks must be in before X's bundles run. Both apps'
    // hooks are installed; only the one serving the page fires.
    builtinPlugins.forEach(registerPlugin);
    initWebpack();
    initXWeb();
    initRelay();
    initSwitches();
    initRouter();
    startEarlyPlugins();
    initExtensionBridge();
    onReady(startAll);

    logger.info(`v${VIBEX_VERSION} loaded`);
}
