import { addSwitchResolver, withValue } from "../core/featureSwitches";
import { css } from "../utils/css";
import { getPluginSetting, isEnabled } from "./manager";
import { definePlugin } from "./types";

const NAME = "TwitterFixes";
const setting = (key: string) => isEnabled(NAME) && !!getPluginSetting(NAME, key);

// Optimizations X wrote but ships switched off.
const SWITCHES: Record<string, string> = {
    // pointer-events:none on the timeline while scrolling, so hover styles
    // aren't recalculated.
    scrollPointerEvents: "timeline_scroll_pointer_events_optimization",
    // Off-screen videos stop measuring their position (a forced layout) on
    // every scroll frame.
    offscreenVideoListeners: "responsive_web_offscreen_video_scroller_removal_enabled",
};

// Registered at load: X reads some of these switches in constructors.
addSwitchResolver((name, result) => {
    for (const [key, sw] of Object.entries(SWITCHES)) {
        if (name === sw && setting(key)) return withValue(result, true);
    }
    return result;
});

/*
 * X's forms keep these profile fields to one line, but its API accepts
 * anything. Crafted profiles use hundreds of thousands of line breaks to make
 * a field millions of pixels tall and freeze the page.
 */
const MAX_PROFILE_TEXT = 120;

// Keeps the new app's profile location and website to one line. It already
// folds line breaks.
const PROFILE_CSS = css`
main div:has(> svg[data-icon="icon-location-pin"]) > :not(svg),
main div:has(> svg[data-icon="icon-link"]) > :not(svg) {
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}
main div:has(> svg[data-icon="icon-location-pin"]),
main div:has(> svg[data-icon="icon-link"]) {
    max-width: 100%;
    min-width: 0;
}
`;

/** Collapses every whitespace run (line breaks included) to one space and caps the length. */
function oneLine(text: unknown): unknown {
    if (typeof text !== "string" || !setting("singleLineProfileText")) return text;
    const flat = text.replace(/\s+/g, " ").trim();
    return flat.length > MAX_PROFILE_TEXT ? `${flat.slice(0, MAX_PROFILE_TEXT - 1)}…` : flat;
}

export default definePlugin({
    name: NAME,
    description: "Fixes for X's own code: smoother scrolling (optimizations X built but ships disabled), and profiles that can't break the page with multi-line text.",
    authors: ["VibeX"],
    required: true,
    settings: {
        scrollPointerEvents: {
            type: "boolean",
            section: "Performance",
            description: "Skip hover effects while the timeline is scrolling",
            default: true,
        },
        offscreenVideoListeners: {
            type: "boolean",
            section: "Performance",
            description: "Stop tracking the position of videos that are off screen",
            default: true,
        },
        singleLineProfileText: {
            type: "boolean",
            section: "Profiles",
            description: "Show profile locations and professional-profile details (address, website, contact) on a single line",
            default: true,
        },
    },
    patches: [
        {
            // Profile header: the location item renders the raw location text.
            find: 'testID:"UserLocation"',
            replacement: {
                match: /(testID:"UserLocation",children:\(0,[\w$]+\.jsx\)\([\w$]+\.[\w$]+,\{children:)([\w$]+)\}/,
                replace: "$1$self.oneLine($2)}",
            },
        },
        {
            // Professional profiles: spotlight modules (location, shop, jobs)
            // render each line element's text: address, website, contact, ...
            find: "bodyLine,children:",
            replacement: {
                match: /(numberOfLines:([\w$]+)\.numberOfLines,onPress:\2\.onPress,size:[\w$]+\?"subtext1":"body",children:)\2\.text\}/,
                replace: "$1$self.oneLine($2.text)}",
            },
        },
    ],

    oneLine,

    start({ settings, addStyle }) {
        if (settings.singleLineProfileText) addStyle(PROFILE_CSS);
    },
});
