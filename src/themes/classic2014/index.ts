import { defineTheme } from "../types";
import { BLUE, COLORS, FAVORITE, NIGHT, PAGE } from "./colors";
import { startLayout } from "./dashboard";
import { LAYOUT } from "./layout";
import { TWEETS } from "./tweets";

/** Twitter in late 2014: its colours, page layout and tweets, light or (with X's dark mode) night. */
export default defineTheme({
    id: "classic-2014",
    name: "Twitter 2014",
    description: "Twitter's web page from 2014: the top bar, the profile card and trends on the left, the stream in the middle, the full-width profile header, 2014's tweets, and the colours, fonts, square avatars and gold Favorite stars. Follows X's Light or Dark mode (dark gets Twitter's later night colours). The layout needs a window at least 1220px wide; narrower ones get the rest. Pairs well with OldTwitterBranding.",
    authors: ["VibeX"],
    swatches: [PAGE, BLUE, NIGHT, FAVORITE],
    css: COLORS + LAYOUT + TWEETS,
    start: startLayout,
});
