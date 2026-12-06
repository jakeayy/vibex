import { css } from "../../utils/css";
import { BLUE } from "./colors";
import { ATTR } from "./dashboard";

// Twitter's 2014 page layout, built from X's own elements with CSS:
//
//  - X's sidebar becomes the 2014 top bar: Home, Notifications, Discover
//    and Me on the left, the bird in the middle, search, messages, the
//    account menu and a Tweet button on the right. These are X's own links
//    and buttons, so unread counts, menus and the composer keep working.
//  - The page is a 1190px canvas. Below it is the dashboard (290px), the
//    timeline (590px) and X's sidebar column (290px).
//
// The profile card and profile header are VibeX's own elements (see
// dashboard.ts); everything of X's is only restyled, never moved, so React
// keeps working with it.
//
// The layout needs room for the 1190px canvas; in narrower windows the
// theme keeps only its colours.

// The layout applies from 1220px wide (the canvas plus a scrollbar and some
// margin; written out in the media queries below).

// X's sidebar: the sticky column that holds the nav rail.
const BAR = `.sticky:has(> [data-rail-overflow])`;
const NAV = `[data-rail-overflow] nav`;
const item = (icon: string) => `${NAV} > :has(svg[data-icon="${icon}"])`;

// The page: the canvas (body's child), its outer grid of X's sidebar and the
// content, and the content grid of main and aside.
const CANVAS = `body > div:has(> div > div > main)`;
const OUTER = `${CANVAS} > div:has(> div > main)`;
const CONTENT = `${OUTER} > div:has(> main)`;
const ASIDE = `${CONTENT} > aside`;
// The column's boxes, by what they hold.
const TRENDS = `section:has(a[href*="src=trend_click"], a[href="/explore"])`;

const on = (attr: string, value?: string) => `:root[${attr}${value ? `="${value}"` : ""}]`;
const PROFILE = on(ATTR.canopy);
// X's profile header (name, bio, buttons), in main's column.
const HEADER = `main > div > div:has(> .\\@container)`;

// The 2014 icons, in X's 24x24 box.
const ENVELOPE = "M2 5h20v14H2zm2 2.4V17h16V7.4l-8 5.3zM5.6 7l6.4 4.3L18.4 7z";
const COG = "M10.5 2h3l.5 2.6c.6.2 1.2.5 1.7.9l2.5-.9 1.5 2.6-2 1.7c.1.6.1 1.3 0 1.9l2 1.7-1.5 2.6-2.5-.9c-.5.4-1.1.7-1.7.9l-.5 2.6h-3l-.5-2.6c-.6-.2-1.2-.5-1.7-.9l-2.5.9-1.5-2.6 2-1.7a6 6 0 0 1 0-1.9l-2-1.7 1.5-2.6 2.5.9c.5-.4 1.1-.7 1.7-.9zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6";
const BIRD = "M23.643 4.937c-.835.37-1.732.62-2.675.733.962-.576 1.7-1.49 2.048-2.578-.9.534-1.897.922-2.958 1.13-.85-.904-2.06-1.47-3.4-1.47-2.572 0-4.658 2.086-4.658 4.66 0 .364.042.718.12 1.06-3.873-.195-7.304-2.05-9.602-4.868-.4.69-.63 1.49-.63 2.342 0 1.616.823 3.043 2.072 3.878-.764-.025-1.482-.234-2.11-.583v.06c0 2.257 1.605 4.14 3.737 4.568-.392.106-.803.162-1.227.162-.3 0-.593-.028-.877-.082.593 1.850 2.313 3.198 4.352 3.234-1.595 1.250-3.604 1.995-5.786 1.995-.376 0-.747-.022-1.112-.065 2.062 1.323 4.510 2.093 7.140 2.093 8.570 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602.910-.658 1.700-1.477 2.323-2.410z";

export const LAYOUT = css`
@media (min-width: 1220px) {

:root {
    /* X keeps its sticky headers and its page height clear of a device's
       notch with this; the top bar takes that place. */
    --safe-area-top: 46px !important;
    --vx-canvas: 1190px;
    --vx-gutter: max(10px, calc((100% - var(--vx-canvas)) / 2));
}

/* ---------------------------------- top bar ---------------------------------- */

${BAR} {
    position: fixed !important;
    inset: 0 0 auto 0 !important;
    z-index: 40;
    width: auto !important;
    height: 46px !important;
    flex-direction: row !important;
    align-items: stretch;
    padding: 0 var(--vx-gutter);
    background: var(--vx14-card);
    border-bottom: 1px solid var(--vx14-bar-border);
    overflow: visible !important;
}
/* No boxes of their own: their items line up in the bar. Without a box,
   the rail's container queries (which hide items in a short rail) are off. */
${BAR} > [data-rail-overflow], ${NAV}, ${BAR} > [data-rail-overflow] > div:last-child {
    display: contents !important;
}

/* The bird, in the middle. */
${BAR} > :first-child {
    position: absolute;
    left: 50%;
    top: 0;
    height: 46px;
    transform: translateX(-50%);
}
${BAR} > :first-child a {
    margin: 0;
    width: 46px;
    height: 46px;
    color: ${BLUE};
    background: none !important;
}
${BAR} > :first-child svg { width: 24px !important; height: 24px !important; }
${BAR} > :first-child svg path { d: path("${BIRD}"); }

/* Nav items: 2014's grey 13px labels with a link-blue underline on hover and
   on the current page. */
${NAV} > * {
    --x-sidebar-expanded: 1;
    width: auto !important;
    height: 46px !important;
    order: 5;
    padding: 0 14px 0 4px;
    color: var(--vx14-nav);
    border-bottom: 0 solid var(--vx14-link);
    transition: border-width .15s ease-in-out, color .15s;
}
${NAV} > :hover, ${NAV} > [aria-current="page"] {
    color: var(--vx14-link);
    border-bottom-width: 4px;
}
${NAV} > * > span {
    padding: 0 !important;
    background: none !important;
    border-radius: 0 !important;
}
/* Icons: X's, at 2014's size. */
${NAV} > * > span > span:first-child { width: 20px !important; height: 20px !important; }
${NAV} > * > span > span:first-child svg { width: 20px !important; height: 20px !important; color: inherit; }
/* Labels. */
${NAV} > * > span > span:nth-child(2) {
    padding-inline: 9px 0 !important;
    font-size: 13px !important;
    font-weight: 700;
    color: inherit;
}
${NAV} > * > span > span:nth-child(2) * { font: inherit !important; color: inherit !important; }

/* Left: Home, Notifications, Discover, Me. X's other pages follow as icons. */
${item("icon-home")} { order: 1; }
${item("icon-bell")} { order: 2; }
${item("icon-search")} { order: 3; }
${item("icon-person")} { order: 4; }
${NAV} > :not(:has(svg:is([data-icon="icon-home"], [data-icon="icon-bell"], [data-icon="icon-search"], [data-icon="icon-person"]))) > span > span:nth-child(2) {
    display: none !important;
}
${NAV} > :not(:has(svg:is([data-icon="icon-home"], [data-icon="icon-bell"], [data-icon="icon-search"], [data-icon="icon-person"]))) {
    padding: 0 6px;
}

/* Right: search (placed over this gap), messages, the More menu as 2014's
   settings cog, the account menu and the Tweet button. */
${item("icon-chat")} {
    order: 20;
    margin-inline-start: auto;
    padding: 0 8px;
}
${item("icon-chat")} svg[data-icon="icon-chat"] path { d: path("${ENVELOPE}"); }
${NAV} > button[data-slot="xds-menu-trigger"] { order: 21; padding: 0 8px; }
${NAV} > button[data-slot="xds-menu-trigger"] svg path { d: path("${COG}"); }
${BAR} > div.mt-auto {
    order: 22;
    width: auto !important;
    padding: 0 !important;
    display: flex;
    align-items: center;
}
${BAR} > div.mt-auto > button {
    height: 46px !important;
    width: auto !important;
    padding: 0 8px !important;
    border-radius: 0 !important;
    background: none !important;
}
${BAR} > div.mt-auto > button > span:not(:first-child) { display: none !important; }
${BAR} > div.mt-auto .x-avatar { width: 32px !important; height: 32px !important; border-radius: 4px !important; }
#sidebar-compose-post {
    order: 23;
    --x-sidebar-expanded: 1;
    display: flex !important;
    align-items: center;
    gap: 6px;
    align-self: center;
    height: 32px !important;
    width: auto !important;
    margin-inline-start: 8px;
    padding: 0 14px 0 10px !important;
    font-size: 14px;
    font-weight: 700;
}
#sidebar-compose-post > span { opacity: 1 !important; font-size: 14px !important; }
#sidebar-compose-post > span:first-child, #sidebar-compose-post svg { width: 18px !important; height: 18px !important; }

/* X's search box, moved into the bar's gap left of messages. */
aside form[role="search"] {
    position: fixed;
    z-index: 41;
    top: 7px;
    right: calc(var(--vx-gutter) + 236px);
    width: 220px;
}
aside form[role="search"] [data-slot="xds-combobox-input-group"] {
    height: 32px !important;
    min-height: 0 !important;
    padding-block: 0 !important;
    font-size: 12px;
    background: var(--vx14-page) !important;
    border-color: var(--vx14-border) !important;
}
/* The search box's sticky frame in the column, now empty. It stays sticky
   (so it's a stacking context of its own) above the bar's z-index, which
   the fixed search box inside it needs to be drawn over the bar. */
aside div:has(> div > form[role="search"]) {
    z-index: 41 !important;
    height: 0 !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
}
/* The column scrolls with the page, as in 2014. Sticky, it would be a
   stacking context below the bar's, with the search box trapped in it. */
aside .sticky:has(form[role="search"]) { position: static !important; }
aside div:has(> div > form[role="search"])::before { display: none !important; }

/* ------------------------------- the columns ------------------------------- */

${CANVAS} {
    max-width: var(--vx-canvas) !important;
    padding-top: 10px;
    padding-inline: 0 !important;
    /* X clips the canvas sideways; the header card's buttons go outside. */
    overflow-x: visible !important;
    --x-main-column-width: 590px !important;
}
${OUTER} { grid-template-columns: minmax(0, 1fr) !important; }
/* X's sidebar column holds only the (fixed) top bar now. */
${OUTER} > div:not(:has(> main)) { display: contents !important; }
${CONTENT} {
    grid-column: 1 / -1 !important;
    grid-template-columns: 290px 590px 290px !important;
    column-gap: 10px;
}
${CONTENT} > main {
    grid-column: 2;
    grid-row: 1;
    position: relative;
    z-index: 1;
    max-width: none !important;
    min-height: 600px;
    align-self: start;
    background: var(--vx14-card);
    border: 1px solid var(--vx14-border) !important;
    border-radius: 5px;
}
/* Pages X shows without its sidebar column (chat, settings) get all of it. */
${CONTENT}:not(:has(> aside)) > main { grid-column: 1 / -1; }

/* X's sidebar column spans the canvas behind main, and its boxes float to
   either side: What's happening on the left under the dashboard card (as
   in 2014), the rest on the right. Floats stack per side, whatever their
   heights. */
${ASIDE} {
    grid-column: 1 / -1;
    grid-row: 1;
    display: flow-root !important;
    width: auto !important;
    min-width: 0 !important;
}
${ASIDE} > div, ${ASIDE} > div > div:has(> section) { display: contents !important; }
${ASIDE} > div > div > :is(section, nav) {
    float: right;
    clear: right;
    width: 290px;
    margin: 0 0 10px;
}
${ASIDE} > div > div > ${TRENDS} { float: left; clear: left; }
${ASIDE}::before {
    content: "";
    float: left;
    width: 290px;
    height: 0;
}
${on(ATTR.dash)} ${ASIDE}::before { height: calc(var(--vx-2014-dash-h, 0px) + 10px); }
/* On profiles the left column is the profile's own; everything goes right. */
${PROFILE} ${ASIDE} > div > div > ${TRENDS} { float: right; clear: right; }

/* 2014's modules: white, square-ish, flat. */
${ASIDE} section {
    border-radius: 5px !important;
    border-color: var(--vx14-border) !important;
    background: var(--vx14-card) !important;
}
${ASIDE} section h2 { font-size: 18px !important; font-weight: 700 !important; }
${ASIDE} nav[aria-label] { padding: 0 !important; }

/* ----------------------------- dashboard card ------------------------------ */

#vx-2014 { display: contents; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: var(--vx14-text); }
#vx-2014 a { color: inherit; text-decoration: none; }
.vx-2014-dash {
    position: absolute;
    z-index: 2;
    top: calc(var(--safe-area-top) + 10px);
    left: var(--vx-gutter);
    width: 290px;
    overflow: hidden;
    background: var(--vx14-card);
    border: 1px solid var(--vx14-border);
    border-radius: 5px;
    box-sizing: border-box;
}
.vx-dash-bg {
    display: block;
    height: 95px;
    background: ${BLUE} center / cover;
    border-bottom: 1px solid var(--vx14-border);
}
.vx-dash-user { position: relative; min-height: 34px; padding: 10px 12px 0 92px; line-height: 1.25; }
.vx-dash-avatar {
    position: absolute;
    left: 8px;
    top: -38px;
    width: 72px;
    height: 72px;
    padding: 2px;
    background: var(--vx14-card);
    border-radius: 7px;
}
.vx-dash-avatar img { width: 72px; height: 72px; border-radius: 5px; display: block; }
.vx-dash-name {
    display: block;
    overflow: hidden;
    font-size: 18px;
    font-weight: 700;
    white-space: nowrap;
    text-overflow: ellipsis;
}
.vx-dash-name:hover { color: var(--vx14-link) !important; text-decoration: underline !important; }
.vx-dash-handle { display: block; font-size: 14px; color: var(--vx14-muted) !important; }
.vx-dash-handle b { font-weight: 400; }

/* TWEETS / FOLLOWING / FOLLOWERS, here and in the canopy. */
#vx-2014 .vx-stats { display: flex; margin: 0; padding: 0; list-style: none; }
.vx-stats a { display: flex; flex-direction: column; letter-spacing: .02em; }
.vx-stat-label { font-size: 10px; font-weight: 500; text-transform: uppercase; color: var(--vx14-muted); }
.vx-stat-value { font-size: 18px; font-weight: 700; color: var(--vx14-link); }
#vx-2014 .vx-2014-dash .vx-stats { gap: 18px; padding: 12px 12px 10px; }
.vx-2014-dash .vx-stats a:hover .vx-stat-label { color: var(--vx14-link); }

/* --------------------------------- profiles --------------------------------- */

.vx-2014-canopy {
    position: absolute;
    top: var(--safe-area-top);
    left: 0;
    right: 0;
}
.vx-canopy-header { position: relative; height: 280px; background: ${BLUE} center / cover; }
.vx-canopy-photo { position: absolute; inset: 0; }
.vx-canopy-nav {
    height: 60px;
    background: var(--vx14-card);
    border-bottom: 1px solid var(--vx14-border);
    box-shadow: 0 1px 3px rgba(0, 0, 0, .12);
}
.vx-canopy-inner { position: relative; width: var(--vx-canvas); height: 100%; margin: 0 auto; }
.vx-canopy-avatar {
    position: absolute;
    left: 0;
    bottom: 2px;
    padding: 5px;
    background: var(--vx14-card);
    border-radius: 12px;
    box-shadow: 0 1px 1px rgba(136, 153, 166, .15);
}
.vx-canopy-avatar img { display: block; width: 200px; height: 200px; border-radius: 8px; }
#vx-2014 .vx-2014-canopy .vx-stats { height: 100%; padding-left: 300px; }
.vx-2014-canopy .vx-stats li { height: 100%; }
.vx-2014-canopy .vx-stats a {
    height: 100%;
    box-sizing: border-box;
    justify-content: center;
    padding: 0 15px;
    border-bottom: 0 solid var(--vx14-link);
    transition: border-width .15s ease-in-out;
}
.vx-2014-canopy .vx-stats a:hover,
.vx-2014-canopy .vx-stats [aria-current] a { border-bottom-width: 4px; }
.vx-2014-canopy .vx-stat-label { font-size: 11px; }
.vx-2014-canopy .vx-stat-value { color: var(--vx14-nav); transition: color .15s; }
.vx-2014-canopy .vx-stats a:hover .vx-stat-value,
.vx-2014-canopy .vx-stats [aria-current] .vx-stat-value { color: var(--vx14-link); }

/* The page starts under the canopy. */
${PROFILE} ${CANVAS} { padding-top: 350px; }

/* X's header bar and header photo give way to the canopy. */
${PROFILE} main > div > div.sticky:first-child,
${PROFILE} main a[href$="/header_photo"] { display: none !important; }
/* Its tabs stick under the top bar instead of under the header. */
${PROFILE} main .sticky[data-orientation="horizontal"] { top: var(--safe-area-top) !important; }

/* X's profile header becomes 2014's header card, in the left column. */
${PROFILE} ${HEADER} {
    position: absolute;
    top: 0;
    right: calc(100% + 11px);
    width: 290px;
}
${PROFILE} main .\\@container { padding: 0 !important; gap: 10px !important; }
/* Its avatar is the canopy's; its counts are in the canopy's bar. */
${PROFILE} main .\\@container a[href$="/photo"],
${PROFILE} main .\\@container div:has(> a[href$="/following"]) { display: none !important; }
${PROFILE} main .\\@container h1 { font-size: 22px !important; font-weight: 700 !important; }
/* Names stacked with combining marks would otherwise climb over the canopy. */
${PROFILE} main .\\@container span:has(> h1) { display: block; overflow: hidden; }
/* Location, website, birthday and join date: one per line, as in 2014. */
${PROFILE} main .\\@container div:has(> div > svg[data-icon="icon-calendar"]) {
    flex-direction: column;
    align-items: flex-start !important;
    gap: 4px !important;
}
${PROFILE} main .\\@container div:has(> svg[data-icon]) > :is(button, div, a) { text-align: start; }
${PROFILE} main .\\@container :is(div, span) { font-size: 14px; }
/* X's buttons (Follow, Edit profile, …) go to the right end of the canopy bar:
   the header card is 290px of the 1190px canvas, and the bar's 60px sit 10px
   above the column. */
${PROFILE} main .\\@container .relative:has(> a[href$="/photo"]) {
    position: static !important;
    min-height: 0 !important;
    padding: 0 !important;
}
${PROFILE} main .\\@container .relative:has(> a[href$="/photo"]) > div {
    position: absolute;
    top: -58px;
    right: calc(290px - var(--vx-canvas) + var(--vx-actions-w, 0px));
}
/* On other people's profiles, Message and Follow are a row of their own
   after the header: they take the bar's right end, left of them the icons. */
${PROFILE} ${HEADER} ~ div:not([tabindex]):has(> div .x-button) {
    position: absolute;
    z-index: 2;
    top: -58px;
    right: -300px;
    gap: 8px !important;
    padding: 0 !important;
}
${PROFILE} ${HEADER} ~ div:not([tabindex]):has(> div .x-button) > div { flex: none !important; width: 110px; }
${PROFILE} ${HEADER} ~ div:not([tabindex]):has(> div .x-button) .x-button { height: 36px !important; }
${PROFILE} ${HEADER}:has(~ div:not([tabindex]) > div .x-button) { --vx-actions-w: 126px; }
${PROFILE} ${HEADER}:has(~ div:not([tabindex]) > div + div .x-button) { --vx-actions-w: 244px; }

/* Below the layout's width, none of this. */
}
@media not (min-width: 1220px) {
    #vx-2014 { display: none !important; }

}

/* 2014's English labels. */
@media (min-width: 1220px) {
    :root[lang^="en"] :is(${item("icon-search")}, ${item("icon-person")}) > span > span:nth-child(2) { font-size: 0 !important; }
    :root[lang^="en"] ${item("icon-search")} > span > span:nth-child(2)::after { content: "Discover"; font-size: 13px; }
    :root[lang^="en"] ${item("icon-person")} > span > span:nth-child(2)::after { content: "Me"; font-size: 13px; }
    :root[lang^="en"] #sidebar-compose-post > span:last-child { font-size: 0 !important; }
    :root[lang^="en"] #sidebar-compose-post > span:last-child::after { content: "Tweet"; font-size: 14px; }
}
`;
