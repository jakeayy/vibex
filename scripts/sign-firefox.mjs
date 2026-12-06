// Signs dist/firefox/ through addons.mozilla.org (AMO). Unlisted (default)
// saves the signed .xpi to dist/vibex-firefox.xpi; listed submits to the AMO
// store for review. Options and credentials: README, "Firefox".
//
//   node scripts/sign-firefox.mjs [--channel unlisted|listed]
//     [--source <zip>] [--no-source] [--license <spdx>]
//     [--category <slug> ...] [--amo-metadata <json>]
//
// Credentials: AMO_JWT_ISSUER / AMO_JWT_SECRET (or WEB_EXT_API_KEY /
// WEB_EXT_API_SECRET), from the environment or .env.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import webExt from "web-ext";

const SOURCE_DIR = "dist/firefox";
const ARTIFACTS_DIR = "dist";
const SIGNED_COPY = "dist/vibex-firefox.xpi";
const SOURCE_ARCHIVE = "dist/vibex-source.zip";
const METADATA_FILE = "dist/amo-metadata.json";
// AMO requires 1-3 category slugs for a listed add-on (per app). See the slug
// list at https://mozilla.github.io/addons-server/topics/api/categories.html .
const DEFAULT_CATEGORIES = ["social-communication", "appearance"];

// Real environment variables take precedence over .env.
try { process.loadEnvFile(); } catch { /* no .env: use the environment as-is */ }

const args = process.argv.slice(2);
let channel = "unlisted";
let sourceArchive;      // explicit --source path
let includeSource = true;
let license;            // SPDX slug for listed versions (defaults to package.json)
let metadataFile;       // explicit --amo-metadata path (full control)
const categories = [];  // --category slugs (repeatable); defaults applied below
for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--channel") channel = args[++i];
    else if (a.startsWith("--channel=")) channel = a.slice("--channel=".length);
    else if (a === "--source") sourceArchive = args[++i];
    else if (a.startsWith("--source=")) sourceArchive = a.slice("--source=".length);
    else if (a === "--no-source") includeSource = false;
    else if (a === "--license") license = args[++i];
    else if (a.startsWith("--license=")) license = a.slice("--license=".length);
    else if (a === "--category") categories.push(args[++i]);
    else if (a.startsWith("--category=")) categories.push(a.slice("--category=".length));
    else if (a === "--amo-metadata") metadataFile = args[++i];
    else if (a.startsWith("--amo-metadata=")) metadataFile = a.slice("--amo-metadata=".length);
    else { console.error(`Unknown argument: ${a}`); process.exit(2); }
}
if (channel !== "unlisted" && channel !== "listed") {
    console.error(`--channel must be "unlisted" or "listed", got "${channel}"`);
    process.exit(2);
}

const apiKey = process.env.AMO_JWT_ISSUER || process.env.WEB_EXT_API_KEY;
const apiSecret = process.env.AMO_JWT_SECRET || process.env.WEB_EXT_API_SECRET;
if (!apiKey || !apiSecret) {
    console.error(
        "Missing AMO credentials. Set AMO_JWT_ISSUER and AMO_JWT_SECRET in the\n" +
        "environment or a .env file (API key + secret from\n" +
        "https://addons.mozilla.org/developers/addon/api/key/).",
    );
    process.exit(1);
}

if (!existsSync(path.join(SOURCE_DIR, "manifest.json"))) {
    console.error(`${SOURCE_DIR}/manifest.json not found. Build it first:\n  npm run build -- --target=firefox`);
    process.exit(1);
}

// Reviewers rebuild from this and compare with the signed xpi, so warn if the
// working tree differs from HEAD.
function buildSourceArchive() {
    mkdirSync(ARTIFACTS_DIR, { recursive: true });
    let dirty = "";
    try {
        dirty = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim();
        execFileSync("git", ["archive", "--format=zip", "-o", SOURCE_ARCHIVE, "HEAD"]);
    } catch (err) {
        console.error(
            `\nCould not create the source archive with git: ${err.message}\n` +
            "Pass a prepared archive with --source <zip>, or --no-source to skip it.",
        );
        process.exit(1);
    }
    if (dirty) {
        console.warn(
            "Warning: the working tree has uncommitted changes. The source archive is\n" +
            "built from HEAD and may not match the signed build, which AMO review checks.\n" +
            "Commit (and ideally tag) before a listed submission.",
        );
    }
    return SOURCE_ARCHIVE;
}

let uploadSourceCode;
if (channel === "listed" && includeSource) {
    uploadSourceCode = sourceArchive ?? buildSourceArchive();
    if (!existsSync(uploadSourceCode)) {
        console.error(`Source archive not found: ${uploadSourceCode}`);
        process.exit(1);
    }
} else if (sourceArchive) {
    console.warn("--source is only used on the listed channel; ignoring it.");
}

// AMO rejects a listed version without a license (an SPDX slug).
let amoMetadata;
if (channel === "listed") {
    if (metadataFile) {
        amoMetadata = metadataFile;
        if (!existsSync(amoMetadata)) {
            console.error(`AMO metadata file not found: ${amoMetadata}`);
            process.exit(1);
        }
    } else {
        const slug = license || JSON.parse(readFileSync("package.json", "utf8")).license;
        if (!slug) {
            console.error("No license for the listed version. Pass --license <SPDX slug> or set one in package.json.");
            process.exit(1);
        }
        const cats = categories.length ? categories : DEFAULT_CATEGORIES;
        mkdirSync(ARTIFACTS_DIR, { recursive: true });
        writeFileSync(METADATA_FILE, JSON.stringify({
            categories: { firefox: cats },
            version: { license: slug },
        }, null, 2));
        amoMetadata = METADATA_FILE;
    }
} else if (metadataFile || license || categories.length) {
    console.warn("--license / --category / --amo-metadata only apply to the listed channel; ignoring them.");
}

// web-ext's package.json isn't exported, but it sits next to its resolved entry.
const webextPkg = path.join(path.dirname(createRequire(import.meta.url).resolve("web-ext")), "package.json");
const webextVersion = JSON.parse(readFileSync(webextPkg, "utf8")).version;

console.log(`Signing ${SOURCE_DIR} on the "${channel}" channel…`);
if (uploadSourceCode) console.log(`Attaching source for review: ${uploadSourceCode}`);
if (amoMetadata) console.log(`Listing metadata: ${amoMetadata}`);
let result;
try {
    result = await webExt.cmd.sign({
        apiKey,
        apiSecret,
        channel,
        sourceDir: SOURCE_DIR,
        artifactsDir: ARTIFACTS_DIR,
        uploadSourceCode,
        amoMetadata,
        webextVersion,
    });
} catch (err) {
    console.error(`\nSigning failed: ${err.message}`);
    process.exit(1);
}

const [downloaded] = result.downloadedFiles ?? [];
if (downloaded) {
    // web-ext returns the bare filename; the file is written under artifactsDir.
    const signed = existsSync(downloaded) ? downloaded : path.join(ARTIFACTS_DIR, downloaded);
    copyFileSync(signed, SIGNED_COPY);
    console.log(`\nSigned: ${signed}\n     → ${SIGNED_COPY}`);
    if (result.id) console.log(`Add-on id: ${result.id}`);
} else {
    // Listed submissions are reviewed and distributed by Mozilla; nothing to download.
    console.log("\nSubmitted to AMO. It will be distributed once Mozilla's review completes.");
    if (result.id) console.log(`Add-on id: ${result.id}`);
}
