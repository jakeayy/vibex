declare const VIBEX_VERSION: string;
declare const VIBEX_BUILD_TIME: string;
/** How this build is installed. */
declare const VIBEX_TARGET: "userscript" | "chrome" | "firefox";

interface Window {
    VibeX: typeof import("./api").VibeX;
    webpackChunk_twitter_responsive_web?: unknown[];
}

// esbuild's text loader: `import logo from "../assets/logo.svg"` gives the markup.
declare module "*.svg" {
    const content: string;
    export default content;
}

// gifenc ships no types; only what src/utils/gif.ts uses.
declare module "gifenc" {
    export type Palette = number[][];
    export interface GifFrameOptions {
        palette?: Palette | null;
        /** Milliseconds (stored in hundredths of a second). */
        delay?: number;
        /** -1 once, 0 forever, n times. */
        repeat?: number;
        transparent?: boolean;
        transparentIndex?: number;
        /** -1 unspecified, 1 keep the frame under the next one, 2 clear to background. */
        dispose?: number;
    }
    export interface Encoder {
        writeFrame(index: Uint8Array, width: number, height: number, opts?: GifFrameOptions): void;
        finish(): void;
        bytes(): Uint8Array;
    }
    export function GIFEncoder(opts?: { initialCapacity?: number; auto?: boolean }): Encoder;
    export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, opts?: { format?: "rgb565" | "rgb444" | "rgba4444" }): Palette;
    export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: "rgb565" | "rgb444" | "rgba4444"): Uint8Array;
}
