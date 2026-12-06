/**
 * A VibeX theme. Themes restyle X's new app (x-web) only: it's built on a
 * small set of CSS variables (`--x-bg-primary`, `--x-fg-primary`,
 * `--x-btn-brand`, …) that a theme overrides, plus whatever rules it adds.
 */
export interface ThemeDef {
    /** Stable id, stored in settings. */
    id: string;
    name: string;
    description: string;
    authors: string[];
    /**
     * Puts X in its light or dark mode underneath the theme, whatever the
     * user picked in X's display settings. X's `dark:` utilities (hover
     * washes, borders) key on `data-theme="dark"`, so a light theme needs
     * this to look right for users who run X in dark mode.
     */
    colorScheme?: "light" | "dark";
    /** A few of the theme's colours, shown in the theme picker. */
    swatches?: string[];
    /** The stylesheet, applied while the theme is selected. Write it as a css`` template. */
    css: string;
    /** For what CSS can't do; runs when the theme is applied and returns its cleanup. */
    start?(): (() => void) | void;
}

/** Identity helper, for type checking. */
export function defineTheme(def: ThemeDef) {
    return def;
}
