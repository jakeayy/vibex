/**
 * Marks a template literal as CSS. Extension builds minify it and drop the tag
 * (see build.mjs); the userscript keeps it as-is.
 */
export function css(strings: TemplateStringsArray, ...values: unknown[]): string {
    return strings.reduce((out, s, i) => out + s + (i < values.length ? String(values[i]) : ""), "");
}
