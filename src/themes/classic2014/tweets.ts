import { css } from "../../utils/css";
import { ATTR } from "./dashboard";

// Tweets as Twitter drew them in late 2014 (the October 2014 stream and
// permalink styles), on X's own tweet markup:
//
//  - in the stream: a 48px square avatar in a 58px gutter, the bold name,
//    @username and time on one 13-14px line, the text at 14px/18px (16px/22px
//    on profiles, as on 2014's new profile pages), and a left-aligned row of
//    small grey actions (Reply, Retweet, Favorite, then bookmark and share)
//    with bold 12px counts that take the action's colour on hover;
//  - "… retweeted" and "Pinned" lines in 12px grey, the icon in the gutter;
//  - the permalink tweet: name at 18px, the text at 26px/32px in Helvetica
//    Neue Light.
//
// X's view counts go: 2014 had none.

// A tweet in a list (timelines, replies, search); quoted tweets inside one aren't.
const ITEM = `main [role="link"][data-href*="/status/"]:not(article *)`;
// The tweet a /status/ page is about.
const FOCAL = `main div[data-navigation-stop]:not([role="link"]):has(> article)`;
const ANY = `:is(${ITEM}, ${FOCAL})`;
// Its header: the avatar (pulled into the gutter), name and @username.
const HEAD = `[data-anchor-to-hovered-child]`;

// 2014's reply arrow, in X's 24x24 box.
const REPLY = "M10 8.5V4L2.5 11.25 10 18.5v-4.6c5.1 0 8.6 1.5 11.5 5.6-1.1-5.6-4.5-10.5-11.5-11z";

export const TWEETS = css`
/* ----------------------------------- stream ---------------------------------- */

${ITEM} { padding: 9px 12px 9px !important; }
${ITEM}:hover { background-color: var(--vx14-card-2); }

/* The gutter: 48px, with 10px to the text. */
${ANY} div:has(> div > [data-post-avatar]) { column-gap: 10px !important; }
${ANY} div:has(> [data-post-avatar]) { width: 48px !important; }
${ANY} [data-post-avatar] > div { width: 48px !important; height: 48px !important; }
${ANY} ${HEAD} { margin-inline-start: -58px !important; gap: 10px !important; }
${ITEM} ${HEAD} { margin-bottom: -30px !important; }
${ANY} ${HEAD} .x-avatar { width: 48px !important; height: 48px !important; }

/* Name, @username and time. */
${ANY} ${HEAD} [dir="auto"].font-semibold { font-weight: 700 !important; }
${ITEM} ${HEAD} span[dir="ltr"],
${ITEM} .x-middot-group a[href*="/status/"] { font-size: 13px !important; }
${ITEM} > article > div > div:last-child { row-gap: 6px !important; }

/* The text. */
${ITEM} article div[dir="auto"].whitespace-pre-wrap { font-size: 14px !important; line-height: 18px; }
:root[${ATTR.page}="profile"] ${ITEM} article div[dir="auto"].whitespace-pre-wrap { font-size: 16px !important; line-height: 22px; }

/* "… retweeted", "Pinned": 12px grey, the icon in the gutter. */
${ITEM} > article > div:has(> span:first-child > svg) {
    column-gap: 10px !important;
    margin-bottom: 2px;
    font-size: 12px !important;
}
${ITEM} > article > div:has(> span:first-child > svg) > span:first-child { width: 48px !important; }
${ITEM} > article > div:has(> span:first-child > svg) :is(div, a, span) { font-size: 12px !important; font-weight: 400 !important; }
${ITEM} > article > div > span:first-child > svg[data-icon^="icon-repost"] { color: #5c913b; }

/* ---------------------------------- actions ---------------------------------- */

/* Left-aligned, 80px apart, small and light grey until hovered. */
${ANY} [role="group"]:has(> [data-engagement-action]) {
    justify-content: flex-start !important;
    width: auto !important;
    margin-inline: -6px 0 !important;
}
${ANY} [role="group"] > div { flex: 0 0 auto !important; min-width: 80px; }
${ANY} [role="group"] > div:has(> a[href*="/status/"]) { display: none !important; }
${ANY} [role="group"] > div:last-child { min-width: 0; }
${ANY} [role="group"] .x-engagement-pill {
    height: 20px !important;
    padding: 0 6px !important;
}
${ANY} [role="group"] .x-engagement-pill::before { display: none !important; }
${ANY} [role="group"] .x-engagement-pill > svg:first-child { width: 16px !important; height: 16px !important; }
/* The icon's grey; X's own colours for hover and for done (favorited, retweeted). */
${ANY} [role="group"] .x-engagement-button.text-secondary { --x-fg-secondary: var(--vx14-icon) !important; }
${ANY} [role="group"] .tabular-nums { font-size: 12px !important; font-weight: 700; padding-inline-start: 4px !important; }
${ANY} [role="group"] .x-engagement-button.text-secondary:not(:hover) .tabular-nums { color: var(--vx14-muted); }

symbol#icon-reply > path { d: path("${REPLY}"); }

/* --------------------------------- permalink --------------------------------- */

${FOCAL} ${HEAD} [dir="auto"].font-semibold { font-size: 18px !important; }
${FOCAL} ${HEAD} span[dir="ltr"] { font-size: 14px !important; }
${FOCAL} article div[dir="auto"].text-lead {
    margin-top: 6px;
    font-size: 26px !important;
    line-height: 32px;
    font-weight: 300 !important;
}
${FOCAL} article div[dir="auto"].text-lead a { font-weight: 300 !important; }
/* Its time line, without the view count. */
${FOCAL} article div.text-secondary > :is(a:has(> div + div), span:has(+ a > div + div)) { display: none !important; }
${FOCAL} article div.text-secondary a { font-size: 13px !important; }
`;
