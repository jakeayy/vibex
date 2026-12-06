import classic2014 from "./classic2014";
import type { ThemeDef } from "./types";

export type { ThemeDef } from "./types";
export { defineTheme } from "./types";

/** The setting value for X's own look. */
export const NO_THEME = "none";

// Add new themes here.
export const builtinThemes: ThemeDef[] = [
    classic2014,
];

export const getTheme = (id: unknown) => builtinThemes.find(t => t.id === id);
