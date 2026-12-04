// Converts X's GIFs back to GIF files. X stores every GIF as a short silent
// H.264 MP4 (`animated_gif` media), so saving one gives an .mp4. This turns
// that MP4 into an animated .gif, entirely in the page:
//
//  1. Frames: decoded with WebCodecs from the MP4's own sample tables (a
//     minimal demuxer below; X's GIF files are plain progressive MP4s with
//     one H.264 track). Where WebCodecs can't decode it, the MP4 plays in a
//     hidden <video> instead, read one seek at a time (slower).
//  2. Colours: one 255-colour palette for the whole GIF, from frames spread
//     across it. The sources were GIFs to begin with, so this matches them as
//     well as per-frame palettes, at a fraction of the cost. A frame the
//     shared palette matches badly (a cut to new colours) gets its own.
//  3. Encoding: gifenc. Frames identical to the previous one are merged into
//     its delay, and pixels unchanged since the previous frame are written as
//     transparent, which keeps the file much smaller.
/*! gifenc (https://github.com/mattdesl/gifenc), bundled into VibeX.
 * The MIT License (MIT)
 * Copyright (c) 2017 Matt DesLauriers
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
 * MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
 * IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
 * OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
 * OR OTHER DEALINGS IN THE SOFTWARE.
 */
import { GIFEncoder, applyPalette, quantize, type Palette } from "gifenc";
import { Logger } from "./logger";

const logger = new Logger("GIF", "#a78bfa");

/** Microseconds, as WebCodecs counts. */
const US = 1_000_000;
/** The transparent colour's index: the shared palette has at most 255 colours. */
const TRANSPARENT = 255;
/** Frames the shared palette is built from. */
const PALETTE_FRAMES = 8;
/** GIF delays are in hundredths of a second, and browsers slow down anything under 2. */
const MIN_DELAY_CS = 2;
/** Sampling rate when frames are read by seeking (no frame list then). */
const SEEK_FPS = 25;
const MAX_SEEK_FRAMES = 1500;

interface FrameSource {
    width: number;
    height: number;
    /** Microseconds. */
    duration: number;
    /** Frames `read` yields. */
    count: number;
    /** Calls `onFrame` for each frame in order (only those in `wanted`, if given). */
    read(onFrame: (image: CanvasImageSource, time: number, index: number) => void, wanted?: Set<number>): Promise<void>;
    close(): void;
}

/* ------------------------------- MP4 demuxing ------------------------------ */

interface Sample {
    offset: number;
    size: number;
    /** Presentation time, µs. */
    time: number;
    duration: number;
    key: boolean;
}

interface VideoTrack {
    codec: string;
    description: Uint8Array;
    width: number;
    height: number;
    duration: number;
    /** In decode order. */
    samples: Sample[];
}

interface Box {
    type: string;
    start: number;
    end: number;
}

/** The first H.264 video track of a progressive (non-fragmented) MP4. */
function readMp4(buf: Uint8Array): VideoTrack {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const u32 = (p: number) => view.getUint32(p);
    const fourcc = (p: number) => String.fromCharCode(buf[p], buf[p + 1], buf[p + 2], buf[p + 3]);

    function* children(parent: { start: number; end: number }): Generator<Box> {
        let p = parent.start;
        while (p + 8 <= parent.end) {
            let size = u32(p);
            let header = 8;
            if (size === 1) {
                size = Number(view.getBigUint64(p + 8));
                header = 16;
            } else if (size === 0) size = parent.end - p;
            if (size < header || p + size > parent.end) throw new Error("Malformed MP4 box");
            yield { type: fourcc(p + 4), start: p + header, end: p + size };
            p += size;
        }
    }
    const child = (parent: Box, type: string) => {
        for (const box of children(parent)) if (box.type === type) return box;
        return undefined;
    };
    const need = (box: Box | undefined, what: string) => {
        if (!box) throw new Error(`MP4 has no ${what}`);
        return box;
    };

    const moov = need(child({ type: "", start: 0, end: buf.length }, "moov"), "moov");
    for (const trak of children(moov)) {
        if (trak.type !== "trak") continue;
        const mdia = need(child(trak, "mdia"), "mdia");
        const hdlr = child(mdia, "hdlr");
        if (!hdlr || fourcc(hdlr.start + 8) !== "vide") continue;

        const mdhd = need(child(mdia, "mdhd"), "mdhd");
        const timescale = u32(mdhd.start + (buf[mdhd.start] === 1 ? 20 : 12));
        const stbl = need(child(need(child(mdia, "minf"), "minf"), "stbl"), "stbl");

        // Sample description: avc1/avc3 (H.264) with its avcC configuration.
        const stsd = need(child(stbl, "stsd"), "stsd");
        const entry = { type: fourcc(stsd.start + 12), start: stsd.start + 8, end: stsd.start + 8 + u32(stsd.start + 8) };
        if (entry.type !== "avc1" && entry.type !== "avc3") throw new Error(`Unsupported codec ${entry.type}`);
        const width = view.getUint16(entry.start + 32);
        const height = view.getUint16(entry.start + 34);
        const avcC = need(child({ type: entry.type, start: entry.start + 86, end: entry.end }, "avcC"), "avcC");
        const description = buf.slice(avcC.start, avcC.end);
        const hex = (b: number) => b.toString(16).padStart(2, "0");
        const codec = `avc1.${hex(description[1])}${hex(description[2])}${hex(description[3])}`;

        // Sample sizes.
        const stsz = need(child(stbl, "stsz"), "stsz");
        const fixedSize = u32(stsz.start + 4);
        const count = u32(stsz.start + 8);
        const sizes = Array.from({ length: count }, (_, i) => fixedSize || u32(stsz.start + 12 + i * 4));

        // Decode times and durations (stts), presentation offsets (ctts).
        const decodeTimes: number[] = [];
        const durations: number[] = [];
        const stts = need(child(stbl, "stts"), "stts");
        let t = 0;
        for (let e = 0, n = u32(stts.start + 4); e < n; e++) {
            const runs = u32(stts.start + 8 + e * 8);
            const delta = u32(stts.start + 12 + e * 8);
            for (let r = 0; r < runs && decodeTimes.length < count; r++, t += delta) {
                decodeTimes.push(t);
                durations.push(delta);
            }
        }
        const offsets = new Array<number>(count).fill(0);
        const ctts = child(stbl, "ctts");
        if (ctts) {
            const signed = buf[ctts.start] === 1;
            for (let e = 0, i = 0, n = u32(ctts.start + 4); e < n; e++) {
                const runs = u32(ctts.start + 8 + e * 8);
                const offset = signed ? view.getInt32(ctts.start + 12 + e * 8) : u32(ctts.start + 12 + e * 8);
                for (let r = 0; r < runs && i < count; r++) offsets[i++] = offset;
            }
        }

        // Keyframes (no stss: every sample is one).
        const stss = child(stbl, "stss");
        const keys = stss ? new Set(Array.from({ length: u32(stss.start + 4) }, (_, i) => u32(stss.start + 8 + i * 4) - 1)) : undefined;

        // File offsets: chunks (stco/co64) holding runs of samples (stsc).
        const co64 = child(stbl, "co64");
        const stco = co64 ?? need(child(stbl, "stco"), "stco");
        const chunkOffsets = Array.from({ length: u32(stco.start + 4) }, (_, i) =>
            co64 ? Number(view.getBigUint64(stco.start + 8 + i * 8)) : u32(stco.start + 8 + i * 4));
        const stsc = need(child(stbl, "stsc"), "stsc");
        const runs = Array.from({ length: u32(stsc.start + 4) }, (_, i) => ({
            firstChunk: u32(stsc.start + 8 + i * 12),
            perChunk: u32(stsc.start + 12 + i * 12),
        }));
        const fileOffsets: number[] = [];
        for (let c = 0, run = 0; c < chunkOffsets.length && fileOffsets.length < count; c++) {
            while (run + 1 < runs.length && runs[run + 1].firstChunk <= c + 1) run++;
            let p = chunkOffsets[c];
            for (let s = 0; s < (runs[run]?.perChunk ?? 0) && fileOffsets.length < count; s++) {
                fileOffsets.push(p);
                p += sizes[fileOffsets.length - 1];
            }
        }
        if (decodeTimes.length < count || fileOffsets.length < count) throw new Error("MP4 sample tables don't match");

        const first = Math.min(...decodeTimes.map((d, i) => d + offsets[i]));
        const us = (ticks: number) => Math.round(ticks * US / timescale);
        const samples = sizes.map((size, i): Sample => {
            if (fileOffsets[i] + size > buf.length) throw new Error("MP4 sample outside the file");
            return {
                offset: fileOffsets[i],
                size,
                time: us(decodeTimes[i] + offsets[i] - first),
                duration: us(durations[i]),
                key: keys ? keys.has(i) : true,
            };
        });
        const duration = Math.max(...samples.map(s => s.time + s.duration));
        return { codec, description, width, height, duration, samples };
    }
    throw new Error("MP4 has no video track");
}

/** Frames decoded with WebCodecs. */
async function decoderSource(buf: Uint8Array): Promise<FrameSource> {
    if (typeof VideoDecoder !== "function") throw new Error("No WebCodecs");
    const track = readMp4(buf);
    const config: VideoDecoderConfig = { codec: track.codec, description: track.description, codedWidth: track.width, codedHeight: track.height };
    if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error(`Can't decode ${track.codec}`);

    return {
        width: track.width,
        height: track.height,
        duration: track.duration,
        count: track.samples.length,
        async read(onFrame, wanted) {
            let failure: unknown;
            let index = 0;
            const decoder = new VideoDecoder({
                // Frames arrive in presentation order, each in its own task.
                output(frame) {
                    try {
                        const i = index++;
                        if (!failure && (!wanted || wanted.has(i))) onFrame(frame, frame.timestamp, i);
                    } catch (e) {
                        failure ??= e;
                    } finally {
                        frame.close();
                    }
                },
                error(e) { failure ??= e; },
            });
            decoder.configure(config);
            for (const s of track.samples) {
                if (failure) break;
                decoder.decode(new EncodedVideoChunk({
                    type: s.key ? "key" : "delta",
                    timestamp: s.time,
                    duration: s.duration,
                    data: buf.subarray(s.offset, s.offset + s.size),
                }));
            }
            try {
                await decoder.flush();
            } finally {
                if (decoder.state !== "closed") decoder.close();
            }
            if (failure) throw failure;
        },
        close() {},
    };
}

/** Frames read from a hidden <video>, one seek each (where WebCodecs can't decode the file). */
async function seekingSource(blob: Blob): Promise<FrameSource> {
    const url = URL.createObjectURL(blob);
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    video.src = url;
    try {
        await new Promise<void>((resolve, reject) => {
            video.onloadeddata = () => resolve();
            video.onerror = () => reject(video.error ?? new Error("Video failed to load"));
        });
    } catch (e) {
        URL.revokeObjectURL(url);
        throw e;
    }
    const seconds = video.duration;
    const count = Math.max(1, Math.min(MAX_SEEK_FRAMES, Math.round(seconds * SEEK_FPS)));
    const step = seconds / count;
    return {
        width: video.videoWidth,
        height: video.videoHeight,
        duration: Math.round(seconds * US),
        count,
        async read(onFrame, wanted) {
            for (let i = 0; i < count; i++) {
                if (wanted && !wanted.has(i)) continue;
                await new Promise<void>((resolve, reject) => {
                    video.onseeked = () => resolve();
                    video.onerror = () => reject(video.error ?? new Error("Seek failed"));
                    // Middle of the frame's slot, clear of the boundary between two frames.
                    video.currentTime = Math.min((i + 0.5) * step, seconds - 0.001);
                });
                onFrame(video, Math.round(i * step * US), i);
            }
        },
        close() {
            video.removeAttribute("src");
            video.load();
            URL.revokeObjectURL(url);
        },
    };
}

/* --------------------------------- Encoding -------------------------------- */

/** Mean squared colour error of `index` against `rgba`, from every 7th pixel. */
function paletteError(rgba: Uint8ClampedArray, index: Uint8Array, palette: Palette) {
    let sum = 0;
    let n = 0;
    for (let p = 0; p < index.length; p += 7, n++) {
        const c = palette[index[p]];
        const o = p * 4;
        const r = rgba[o] - c[0], g = rgba[o + 1] - c[1], b = rgba[o + 2] - c[2];
        sum += r * r + g * g + b * b;
    }
    return n ? sum / (n * 3) : 0;
}

function sameIndices(a: Uint8Array, b: Uint8Array) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

async function encode(source: FrameSource, onProgress?: (fraction: number) => void): Promise<Blob> {
    const { width: w, height: h, count } = source;
    if (!w || !h) throw new Error("Video has no size");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No 2D canvas");
    const pixels = (image: CanvasImageSource) => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(image, 0, 0, w, h);
        return ctx.getImageData(0, 0, w, h).data;
    };

    // Pass 1: the shared palette, from frames spread across the GIF (the first included).
    const picks = new Set(Array.from({ length: Math.min(PALETTE_FRAMES, count) }, (_, k) => Math.floor(k * count / Math.min(PALETTE_FRAMES, count))));
    const picked: Uint8ClampedArray[] = [];
    await source.read(image => { picked.push(pixels(image)); }, picks);
    if (!picked.length) throw new Error("No frames");
    const sample = new Uint8ClampedArray(picked.length * w * h * 4);
    picked.forEach((frame, k) => sample.set(frame, k * w * h * 4));
    const palette = quantize(sample, TRANSPARENT, { format: "rgb565" });
    // The colour table is padded to 256 entries; the last is the transparent one.
    const table: Palette = [...palette, ...Array.from({ length: 256 - palette.length }, () => [0, 0, 0])];
    // How well the palette fits frames it was made from: frames far worse than that get their own.
    const baseline = picked.reduce((sum, f) => sum + paletteError(f, applyPalette(f, palette, "rgb565"), palette), 0) / picked.length;
    const threshold = Math.max(baseline * 4, 64);
    onProgress?.(0.1);

    // Pass 2: encode, one frame behind (a frame's delay is only known once the next one arrives).
    const gif = GIFEncoder();
    let held: { index: Uint8Array; local?: Palette; start: number } | undefined;
    /** What the GIF shows after the frames written so far (shared-palette indices), for transparency. */
    let shown: Uint8Array | undefined;
    let written = 0;

    const flush = (end: number) => {
        if (!held) return;
        let index = held.index;
        let transparent = false;
        if (!held.local && shown) {
            index = new Uint8Array(held.index);
            for (let i = 0; i < index.length; i++) if (index[i] === shown[i]) index[i] = TRANSPARENT;
            transparent = true;
        }
        gif.writeFrame(index, w, h, {
            // The first frame's palette becomes the GIF's global colour table.
            palette: written === 0 ? table : held.local ?? null,
            delay: Math.max(MIN_DELAY_CS, end - held.start) * 10,
            repeat: 0,
            transparent,
            transparentIndex: TRANSPARENT,
            dispose: 1,
        });
        shown = held.local ? undefined : held.index;
        written++;
    };

    let seen = 0;
    await source.read((image, time) => {
        seen++;
        if (seen % 8 === 0) onProgress?.(0.1 + 0.9 * seen / count);
        const start = Math.round(time / 10_000);
        if (held && start - held.start < MIN_DELAY_CS) return;
        const rgba = pixels(image);
        let index = applyPalette(rgba, palette, "rgb565");
        let local: Palette | undefined;
        if (written > 0 || held) {
            if (paletteError(rgba, index, palette) > threshold) {
                local = quantize(rgba, 256, { format: "rgb565" });
                index = applyPalette(rgba, local, "rgb565");
            }
        }
        if (held && !local && !held.local && sameIndices(index, held.index)) return;
        flush(start);
        held = { index, local, start };
    });
    flush(Math.max(Math.round(source.duration / 10_000), (held?.start ?? 0) + MIN_DELAY_CS));
    gif.finish();
    onProgress?.(1);
    return new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: "image/gif" });
}

/**
 * Whether pixels read from a canvas are (nearly) the ones drawn. Some
 * anti-fingerprinting (Firefox's resistFingerprinting, as LibreWolf and Tor
 * Browser ship it) returns random data, which would turn the GIF into noise.
 * Others shift a few pixels by a level or two, consistently: that's harmless.
 */
function canvasReadsBack() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.fillStyle = "#336699";
    ctx.fillRect(0, 0, 16, 16);
    const a = ctx.getImageData(0, 0, 16, 16).data;
    const b = ctx.getImageData(0, 0, 16, 16).data;
    const want = [0x33, 0x66, 0x99];
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
        if (i % 4 !== 3 && Math.abs(a[i] - want[i % 4]) > 8) return false;
    }
    return true;
}

/** An animated GIF from one of X's GIF MP4s. `onProgress` gets 0..1. */
export async function mp4ToGif(mp4: Blob, onProgress?: (fraction: number) => void): Promise<Blob> {
    if (!canvasReadsBack()) throw new Error("This browser randomizes canvas data (anti-fingerprinting), so it can't convert GIFs");
    const started = performance.now();
    let source: FrameSource | undefined;
    try {
        source = await decoderSource(new Uint8Array(await mp4.arrayBuffer()));
        return await encode(source, onProgress);
    } catch (e) {
        logger.warn("Decoding the GIF with WebCodecs failed, reading it frame by frame instead", e);
        source = await seekingSource(mp4);
        return await encode(source, onProgress);
    } finally {
        source?.close();
        logger.debug(`Converted a GIF in ${Math.round(performance.now() - started)} ms`);
    }
}
