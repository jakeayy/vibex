/**
 * A VibeX theme. Applies to X's new app only, by overriding its CSS variables
 * (`--x-bg-primary`, `--x-fg-primary`, `--x-btn-brand`, …) and adding rules.
 */
export interface ThemeDef {
    /** Stable id, stored in settings. */
    id: string;
    name: string;
    description: string;
    authors: string[];
    /**
     * Forces X's light or dark mode under the theme. X's `dark:` utilities key
     * on `data-theme="dark"`, so a light theme needs this for users in dark mode.
     */
    colorScheme?: "light" | "dark";
    /** A few of the theme's colours, shown in the theme picker. */
    swatches?: string[];
    /** The stylesheet, applied while the theme is selected. Write it as a css`` template. */
    css: string;
    /** For what CSS can't do; runs when the theme is applied and returns its cleanup. */
    start?(): (() => void) | void;
}

/** Defines a theme with type checking. */
export function defineTheme(def: ThemeDef) {
    return def;
}
