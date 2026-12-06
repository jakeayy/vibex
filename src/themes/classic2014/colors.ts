import { css } from "../../utils/css";

// Twitter's web look from 2014, with colours, fonts and sizes taken from
// its stylesheets of October 2014 (twitter_core.bundle.css via the Wayback
// Machine): a light grey-blue page with white columns, Helvetica Neue at
// 14px, #292F33 text, #8899A6 secondary text, #E1E8ED borders, #0084B4
// links, #55ACEE buttons, square avatars, a gold Favorite star and green
// Retweets.
//
// Twitter had no dark mode in 2014. In X's dark mode the theme uses the
// palette of the night mode Twitter added later (2016-2019: deep blue-grey
// #15202B columns on #10171E, #38444D borders), with 2014's blues, star and
// layout on top.
//
// The palette is a set of --vx14-* variables, per colour scheme, and X's
// own tokens point at them. They're set on every [data-theme], so X's
// menus, dialogs and photo viewer (which carry their own data-theme) get
// the matching palette.

export const PAGE = "#f5f8fa";
export const BLUE = "#55acee";
export const TEXT = "#292f33";
export const NIGHT = "#15202b";
export const FAVORITE = "#ffac33";
const RETWEET = "#5c913b";

export const COLORS = css`
:root, [data-theme] {
    --vx14-scheme: light;
    --vx14-page: #f5f8fa;
    --vx14-card: #fff;
    --vx14-card-2: #f5f8fa;
    --vx14-card-3: #e1e8ed;
    --vx14-border: #e1e8ed;
    --vx14-border-hover: #ccd6dd;
    --vx14-border-active: #aab8c2;
    --vx14-text: #292f33;
    --vx14-muted: #8899a6;
    --vx14-faint: #aab8c2;
    --vx14-nav: #66757f;
    --vx14-icon: #aab8c2;
    --vx14-link: #0084b4;
    --vx14-bar-border: rgba(0, 0, 0, .15);
    --vx14-ghost-hover: #e8f5fd;
    --vx14-ghost-pressed: #d3ebfb;
}
:root[data-theme="dark"], [data-theme="dark"] {
    --vx14-scheme: dark;
    --vx14-page: #10171e;
    --vx14-card: #15202b;
    --vx14-card-2: #192734;
    --vx14-card-3: #22303c;
    --vx14-border: #38444d;
    --vx14-border-hover: #4b5c69;
    --vx14-border-active: #657786;
    --vx14-text: #f5f8fa;
    --vx14-muted: #8899a6;
    --vx14-faint: #657786;
    --vx14-nav: #8899a6;
    --vx14-icon: #657786;
    --vx14-link: #55acee;
    --vx14-bar-border: #10171e;
    --vx14-ghost-hover: rgba(85, 172, 238, .1);
    --vx14-ghost-pressed: rgba(85, 172, 238, .2);
}

/* X's colour tokens. [data-theme] covers the menus and dialogs X themes
   separately; !important outranks X's per-theme blocks. */
:root, :root[data-theme], [data-theme] {
    color-scheme: var(--vx14-scheme) !important;
    --x-font-brand: "Helvetica Neue", Helvetica, Arial, sans-serif !important;
    /* 15px body text -> 2014's 14px: X sizes text as n / root-font-size rem
       (16 by default). Set here rather than --x-font-scale, which is left
       to X, so a font size X applies on top still works. */
    --x-root-font-size: 17.143 !important;
    /* X's 8-32px corners -> 2-8px. */
    --x-radius-m: .25 !important;

    --x-bg-primary: var(--vx14-card) !important;
    --x-bg-secondary: var(--vx14-card-2) !important;
    --x-bg-tertiary: var(--vx14-card-3) !important;
    --x-bg-modal: var(--vx14-card) !important;
    --x-bg-sheets: var(--vx14-card) !important;
    --x-bg-inputs: var(--vx14-card-2) !important;

    --x-fg-primary: var(--vx14-text) !important;
    --x-fg-secondary: var(--vx14-muted) !important;
    --x-fg-tertiary: var(--vx14-faint) !important;
    --x-fg-brand: var(--vx14-link) !important;
    --x-fg-inverted: #fff !important;

    --x-border-normal: var(--vx14-border) !important;
    --x-border-divider: var(--vx14-border) !important;
    --x-border-hover: var(--vx14-border-hover) !important;
    --x-border-active: var(--vx14-border-active) !important;

    --x-hover-faint: var(--vx14-card-2) !important;
    --x-hover-subtle: var(--vx14-card-2) !important;

    /* X's black "primary" buttons (Post, Follow) are 2014's blue ones. */
    --x-btn-primary: #55acee !important;
    --x-btn-primary-hover: #3b94d9 !important;
    --x-btn-primary-pressed: #3b88c3 !important;
    --x-btn-brand: #55acee !important;
    --x-btn-brand-hover: #3b94d9 !important;
    --x-btn-brand-pressed: #3b88c3 !important;
    --x-btn-secondary: var(--vx14-card-2) !important;
    --x-btn-secondary-hover: var(--vx14-card-3) !important;
    --x-btn-secondary-pressed: var(--vx14-border-hover) !important;
    --x-btn-ghost-hover: var(--vx14-ghost-hover) !important;
    --x-btn-ghost-pressed: var(--vx14-ghost-pressed) !important;

    --x-blue-500: #55acee !important;
    --x-brand-subtle: var(--vx14-ghost-hover) !important;
    --x-ring: #55acee !important;
}

/* Squircle-capable browsers get a bigger multiplier from X on each element. */
@supports (corner-shape: squircle) {
    :is(.rounded-xs, .rounded-sm, .rounded, .rounded-md, .rounded-lg, .rounded-xl) {
        --x-radius-m: .25 !important;
        corner-shape: round !important;
    }
}

/* Columns on the page's background. */
html, body { background-color: var(--vx14-page) !important; }
main { background-color: var(--vx14-card); }
/* The fade behind the sidebar's sticky search box. */
aside [class*="before:bg-primary"]::before { background-color: var(--vx14-page) !important; }

/* Square avatars and square-cornered buttons. */
.x-avatar { border-radius: 5px !important; }
.x-button, #sidebar-compose-post { border-radius: 4px !important; }

/* Favorites: a gold star instead of a pink heart, in the heart's 24x24 box.
   The outline (an inner star wound the other way, so it's cut out) replaces
   the sprite symbol every Like button <use>s; the filled one, an inline icon.
   Written out rather than interpolated: the minifier skips templates with
   interpolations inside quoted strings. */
symbol#icon-heart > path {
    d: path("M12 2.5L14.53 9.42L21.89 9.69L16.09 14.23L18.11 21.31L12 17.2L5.89 21.31L7.91 14.23L2.11 9.69L9.47 9.42zM10.82 11.27L7.38 11.4L10.09 13.52L9.14 16.83L12 14.91L14.86 16.83L13.91 13.52L16.62 11.4L13.18 11.27L12 8.04z");
}
svg[data-icon="icon-heart-fill"] > path {
    d: path("M12 2.5L14.53 9.42L21.89 9.69L16.09 14.23L18.11 21.31L12 17.2L5.89 21.31L7.91 14.23L2.11 9.69L9.47 9.42z");
}
svg[data-icon="icon-heart-fill"] { color: ${FAVORITE}; }
.x-engagement-button {
    --x-magenta-500: ${FAVORITE} !important;
    --x-green-500: ${RETWEET} !important;
}
`;
