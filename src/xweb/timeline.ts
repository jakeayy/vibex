// Reading posts and filtering timelines in GraphQL payloads.
//
// readPost understands both of X's schemas: the legacy app's (text and
// mentions under `legacy`) and x-web's (`details.full_text`,
// `mention_entities`, `legacy.retweeted_status_results`, ...).
import { afterHydration } from ".";
import { recordIDs, updateStore, type PayloadInfo } from "./relay";

/** The post inside a `tweet_results.result`, without visibility/preview wrappers. */
export function unwrapTweet(result: any): any {
    if (result?.__typename === "TweetWithVisibilityResults" || result?.__typename === "TweetPreviewDisplay") return result.tweet;
    return result;
}

export interface PostAuthor {
    id: string;
    screenName: string;
    following: boolean;
    blocking: boolean;
    /** Whether the data said if you follow them (`following` is false when it didn't). */
    relationshipKnown: boolean;
}

export interface Post {
    id: string;
    /** Full text, with links expanded (t.co links are appended in full). */
    text: string;
    author?: PostAuthor;
    /** Screen names this post @mentions. */
    mentions: string[];
    /** Screen name of the account it replies to. */
    replyTo?: string;
    retweet?: Post;
    quote?: Post;
}

export function readPost(result: any, depth = 0): Post | undefined {
    const t = unwrapTweet(result);
    if (!t || typeof t.rest_id !== "string" || depth > 3) return;
    const legacy = t.legacy ?? {};
    const user = t.core?.user_results?.result;
    const rel = user?.relationship_perspectives ?? {};
    const urls: string[] = (t.url_entities ?? legacy.entities?.urls ?? []).map((u: any) => u?.expanded_url).filter(Boolean);
    return {
        id: t.rest_id,
        text: [t.note_tweet?.note_tweet_results?.result?.text ?? t.details?.full_text ?? legacy.full_text ?? "", ...urls].join(" "),
        author: user?.rest_id ? {
            id: user.rest_id,
            screenName: user.core?.screen_name ?? user.legacy?.screen_name ?? "",
            following: !!(rel.following ?? user.is_following ?? user.legacy?.following),
            blocking: !!(rel.blocking ?? user.legacy?.blocking),
            relationshipKnown: typeof (rel.following ?? user.is_following ?? user.legacy?.following) === "boolean",
        } : undefined,
        mentions: (t.mention_entities ?? legacy.entities?.user_mentions ?? []).map((m: any) => m?.screen_name).filter(Boolean),
        replyTo: t.reply_to_user_results?.result?.core?.screen_name ?? legacy.in_reply_to_screen_name ?? undefined,
        retweet: readPost(legacy.retweeted_status_results?.result ?? legacy.retweeted_status_result?.result, depth + 1),
        quote: readPost(t.quoted_tweet_results?.result ?? t.quoted_status_result?.result, depth + 1),
    };
}

/** Calls `fn` with every post object (`tweet_results.result`) anywhere in a payload. */
export function forEachTweetResult(node: unknown, fn: (result: any) => void, depth = 0) {
    if (!node || typeof node !== "object" || depth > 60) return;
    if (Array.isArray(node)) {
        for (const item of node) forEachTweetResult(item, fn, depth + 1);
        return;
    }
    const o = node as Record<string, any>;
    if (o.tweet_results?.result) fn(o.tweet_results.result);
    for (const k in o) forEachTweetResult(o[k], fn, depth + 1);
}

/* --------------------------------- timelines -------------------------------- */

/** Decides about one timeline item from its content (TimelineTweet, TimelineUser, TimelineTrend, ...). */
export type ItemFilter = (content: any) => boolean;

const contentOf = (entry: any) => entry?.content?.content;
const isPost = (content: any) => !!content?.tweet_results;

/**
 * Filters a batch of entries (or module items). Items in modules are
 * filtered one by one, and a module left without its posts goes too.
 *
 * A batch that had posts is never left with none: X treats an empty batch
 * as "nothing loaded" and fetches the next one straight away, which on a
 * timeline full of filtered posts would loop through requests.
 */
function filterBatch(entries: any[], drop: ItemFilter, removed: any[], removedIds: Set<string>): any[] {
    let hadPosts = false, keptPosts = false;
    const gone: any[] = [];
    const goneIds: string[] = [];
    const out: any[] = [];
    for (const entry of entries) {
        const kind = entry?.content?.__typename;
        if (kind === "TimelineTimelineModule" && Array.isArray(entry.content.items)) {
            const all: any[] = entry.content.items;
            const items = all.filter(item => {
                const content = item?.item?.content;
                if (!content || !drop(content)) return true;
                gone.push(content);
                goneIds.push(item.entry_id);
                return false;
            });
            const hasPosts = all.some(item => isPost(item?.item?.content));
            const keeps = items.some(item => isPost(item?.item?.content));
            hadPosts ||= hasPosts;
            keptPosts ||= keeps;
            if (hasPosts && !keeps) {
                goneIds.push(entry.entry_id);
                continue;
            }
            out.push(items.length === all.length ? entry : { ...entry, content: { ...entry.content, items } });
        } else {
            const content = kind === "TimelineTimelineItem" ? contentOf(entry) : entry?.item?.content;
            const post = isPost(content);
            hadPosts ||= post;
            if (content && drop(content)) {
                gone.push(content);
                goneIds.push(entry.entry_id);
                continue;
            }
            keptPosts ||= post;
            out.push(entry);
        }
    }
    if (!gone.length || (hadPosts && !keptPosts)) return entries;
    removed.push(...gone);
    for (const id of goneIds) if (typeof id === "string") removedIds.add(id);
    return out;
}

/**
 * Removes the items `drop` picks from every timeline in a GraphQL payload
 * (entries added to the timeline and items added to modules). Edits `data`
 * in place and returns the contents removed; their entry IDs go in
 * `removedIds`.
 */
function filterPayload(data: unknown, drop: ItemFilter, removedIds: Set<string>): any[] {
    const removed: any[] = [];
    const walk = (node: unknown, depth: number) => {
        if (!node || typeof node !== "object" || depth > 12) return;
        if (Array.isArray(node)) {
            for (const item of node) walk(item, depth + 1);
            return;
        }
        const o = node as Record<string, any>;
        if (o.__typename === "TimelineAddEntries" && Array.isArray(o.entries)) {
            o.entries = filterBatch(o.entries, drop, removed, removedIds);
            return;
        }
        if (o.__typename === "TimelineAddToModule" && Array.isArray(o.module_items)) {
            o.module_items = filterBatch(o.module_items, drop, removed, removedIds);
            return;
        }
        for (const k in o) walk(o[k], depth + 1);
    };
    walk(data, 0);
    return removed;
}

/**
 * Removes the items `drop` picks from every timeline in a GraphQL payload
 * and returns the contents removed.
 *
 * A payload streamed with the server-rendered page is left as it is (React
 * must hydrate what the server rendered); its items are taken out of X's
 * timelines in the store once the page has hydrated instead.
 */
export function filterTimelines(data: unknown, drop: ItemFilter, info?: PayloadInfo): any[] {
    const ids = new Set<string>();
    if (!info?.ssr) return filterPayload(data, drop, ids);
    const removed = filterPayload(structuredClone(data), drop, ids);
    if (ids.size) afterHydration(() => removeTimelineEntries(ids));
    return removed;
}

/**
 * Takes entries (and module items) out of the timelines X has built in its
 * Relay store (`<timeline>:__timeline_urt` records), by entry ID.
 */
export function removeTimelineEntries(ids: Set<string>) {
    const timelines = recordIDs().filter(id => id.endsWith(":__timeline_urt"));
    if (!timelines.length) return;
    updateStore(store => {
        const keep = (r: any) => !r || !ids.has(r.getValue("entry_id"));
        for (const id of timelines) {
            const timeline = store.get(id);
            const entries: any[] | null = timeline?.getLinkedRecords("entries");
            if (!entries) continue;
            for (const entry of entries) {
                const content = entry?.getLinkedRecord("content");
                const items: any[] | null = content?.getType() === "TimelineTimelineModule" ? content.getLinkedRecords("items") : null;
                if (items && !items.every(keep)) content.setLinkedRecords(items.filter(keep), "items");
            }
            if (entries.every(keep)) continue;
            const kept = entries.filter(keep);
            if (timeline.getValue("entry_count") === entries.length) timeline.setValue(kept.length, "entry_count");
            timeline.setLinkedRecords(kept, "entries");
        }
    });
}
