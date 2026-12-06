import { addSwitchResolver, withValue } from "../core/featureSwitches";
import { afterHydration } from "../xweb";
import { addPayloadHandler, recordIDs, updateStore } from "../xweb/relay";
import { isEnabled } from "./manager";
import { definePlugin } from "./types";

const NAME = "BypassAgeVerification";

/*
 * X sends age-restricted posts in full and only marks them with
 * interstitial_action = "AgeVerificationPrompt". Every place that acts on the
 * mark also checks this switch. With it off, X treats the post like other
 * sensitive media. Nothing is sent to X.
 */
const AGE_ASSURANCE_SWITCH = "rweb_age_assurance_flow_enabled";

// Registered at load: X reads switches from its first render.
addSwitchResolver((name, result) => {
    if (name !== AGE_ASSURANCE_SWITCH || !isEnabled(NAME) || result?.value !== true) return result;
    return withValue(result, false);
});

/*
 * X's new app has no switch for this and decides from the data: an
 * interstitial_action hides the media behind the age prompt; without one it's
 * blurred behind "Show". So the action is cleared before X renders the post.
 */
const AGE_GATE = "AgeVerificationPrompt";

/** Clears the age gate everywhere in a GraphQL response; returns how many it found. */
function clearAgeGates(node: unknown, depth = 0): number {
    if (!node || typeof node !== "object" || depth > 60) return 0;
    let n = 0;
    if (Array.isArray(node)) {
        for (const item of node) n += clearAgeGates(item, depth + 1);
        return n;
    }
    const o = node as Record<string, any>;
    if (o.interstitial_action === AGE_GATE) {
        o.interstitial_action = null;
        n++;
    }
    for (const k in o) {
        const v = o[k];
        if (v && typeof v === "object") n += clearAgeGates(v, depth + 1);
    }
    return n;
}

const hasAgeGate = (data: unknown) => JSON.stringify(data)?.includes(`"${AGE_GATE}"`) ?? false;

/** The same, in X's store, for data the server already rendered (after hydration). */
function clearStoredAgeGates() {
    updateStore(store => {
        for (const id of recordIDs()) {
            const record = store.get(id);
            if (record?.getValue("interstitial_action") === AGE_GATE) record.setValue(null, "interstitial_action");
        }
    });
}

export default definePlugin({
    name: NAME,
    description: "Shows age-restricted media like other sensitive media (behind X's usual \"Show\" cover) instead of asking you to verify your age.",
    authors: ["VibeX"],
    start({ onStop }) {
        onStop(addPayloadHandler((data, _operation, info) => {
            // Streamed with the server-rendered page: React must hydrate it as it is.
            if (info.ssr) {
                if (hasAgeGate(data)) afterHydration(clearStoredAgeGates);
                return;
            }
            clearAgeGates(data);
        }));
    },
});
