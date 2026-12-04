// X's REST API (api.x.com/1.1/...) in x-web, through X's own client.
//
// X's new app sends REST requests with one helper, `request(path, options)`:
// it adds the session's credentials, the CSRF token and the per-request
// signature X's API requires (without it, protected endpoints answer 404).
// VibeX calls that helper, found in X's modules (see modules.ts), so its
// requests are exactly the ones X's own buttons send.
import { lazyXExport } from "./modules";

/** X's request helper: `async (path, { method, headers, body, schema }) => Response`. */
const requestHelper = lazyXExport("API client", (fn, src) =>
    fn.length === 2 && src.length < 600 && src.includes("deferBounceCheck") && src.includes("schema"));

/** Sends a request through X's own API client. Throws if it isn't available or the request fails. */
export async function xRequest(path: string, init: { method?: string; headers?: Record<string, string>; body?: BodyInit } = {}): Promise<Response> {
    const request = await requestHelper();
    if (!request) throw new Error("X's API client wasn't found");
    const res = await request(path, init);
    if (res instanceof Response && !res.ok) throw new Error(`HTTP ${res.status} from ${path}`);
    return res;
}

/** Whether X's API client can be reached (for the About page and plugins' fallbacks). */
export const hasXRequest = async () => !!(await requestHelper());

/** A POST with form fields, as X sends them. */
export const formPost = (fields: Record<string, string>) => ({
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
});
