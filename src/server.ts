import fsPromises from "fs/promises";
import path from "path";
import { downloadAndExtractGeoLite } from "./downloader.js";
import maxmind, { Reader } from "maxmind";
import type { CountryResponse } from "maxmind";

const PORT = 3000;
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "GeoLite2-Country.mmdb");

let lookup: Reader<CountryResponse> | null = null;

async function loadDbIfExists() {
    try {
        await fsPromises.access(DB_PATH);
        lookup = await maxmind.open(DB_PATH);
        console.log("Loaded DB from", DB_PATH);
    } catch (e: unknown) {
        if (e instanceof Error) {
            console.warn("DB not available:", e.message);
        } else {
            console.warn("DB not available:", String(e));
        }
    }
}

async function updateDbIfPossible() {
    const key = process.env.MAXMIND_LICENSE_KEY;
    const accountId = process.env.MAXMIND_ACCOUNT_ID;
    if (!key || !accountId) return;
    try {
        console.log("Downloading GeoLite2-Country...");
        const mmdb = await downloadAndExtractGeoLite(accountId, key, DATA_DIR);
        console.log("Downloaded mmdb to", mmdb);
        await loadDbIfExists();
    } catch (e: unknown) {
        if (e instanceof Error) {
            console.error("Update failed:", e.message);
        } else {
            console.error("Update failed:", e);
        }
    }
}

function isValidIp(ip: string) {
    if (!ip) return false;
    // simple check for ipv4 and ipv6
    const ipv4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
    const ipv6 = /:/;
    return ipv4.test(ip) || ipv6.test(ip);
}

function handleLookup(ip: string) {
    if (!lookup) return null;
    try {
        const r = lookup.get(ip);
        if (!r) return null;
        if (r && r.country && r.country.iso_code) return r.country.iso_code;
        if (r && r.registered_country && r.registered_country.iso_code) return r.registered_country.iso_code;
        return null;
    } catch (e) {
        return null;
    }
}

async function main() {
    await fsPromises.mkdir(DATA_DIR, { recursive: true });
    await loadDbIfExists();
    // attempt download in background if key present
    updateDbIfPossible();

    // schedule updates every 48 hours
    setInterval(updateDbIfPossible, 1000 * 60 * 60 * 48);

    // start bun server
    Bun.serve({
        port: PORT,
        async fetch(req: Request) {
            const url = new URL(req.url);
            const ip = url.pathname.replace(/^\//, "");

            if (!ip) {
                return new Response("Usage: GET /<ip>\n", { status: 200 });
            }

            if (!isValidIp(ip)) {
                return new Response("Invalid IP", { status: 400 });
            }

            const code = handleLookup(ip);
            if (code) return new Response(code, { status: 200 });

            return new Response("Not found", { status: 404 });
        },
    });

    console.log(`Server running on http://localhost:${PORT}`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
