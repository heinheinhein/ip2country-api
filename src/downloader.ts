import fs from "fs/promises";
import path from "path";
import os from "os";
import * as tar from "tar";
import crypto from "crypto";

const GEO_URL = "https://download.maxmind.com/geoip/databases/GeoLite2-Country/download?suffix=tar.gz";
const GEO_SHA_URL = "https://download.maxmind.com/geoip/databases/GeoLite2-Country/download?suffix=tar.gz.sha256";

export async function downloadAndExtractGeoLite(
    accountId: string,
    licenseKey: string,
    outDir: string,
): Promise<string> {
    const license = licenseKey;
    if (!accountId || !license) throw new Error("MAXMIND_ACCOUNT_ID and MAXMIND_LICENSE_KEY must be set");

    const auth = "Basic " + Buffer.from(`${accountId}:${license}`).toString("base64");

    const tmpFile = path.join(os.tmpdir(), `geolite-${Date.now()}.tar.gz`);
    await fs.mkdir(outDir, { recursive: true });

    // fetch .sha256 first
    const shaRes = await fetch(GEO_SHA_URL, { headers: { Authorization: auth } });
    if (!shaRes.ok) throw new Error(`Failed to fetch sha256: ${shaRes.status} ${shaRes.statusText}`);
    const shaText = (await shaRes.text()).trim();
    const expected = shaText.split(/\s+/)[0];

    // download tarball
    const res = await fetch(GEO_URL, { headers: { Authorization: auth } });
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);

    const arrayBuffer = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);

    // verify sha256
    const hash = crypto.createHash("sha256").update(buf).digest("hex");
    if (expected && expected !== hash) {
        throw new Error(`SHA256 mismatch: expected ${expected} got ${hash}`);
    }

    await fs.writeFile(tmpFile, buf);

    // extract tarball into outDir
    await tar.x({ file: tmpFile, cwd: outDir });
    // find the .mmdb file in outDir (tarball contains a directory like GeoLite2-Country_YYYYMMDD/GeoLite2-Country.mmdb)
    // we'll copy it atomically into `GeoLite2-Country.mmdb` and then clean up the extracted release dir and tmp file

    async function installAndCleanup(mmdbPath: string) {
        const dest = path.join(outDir, "GeoLite2-Country.mmdb");
        const tempDest = dest + ".tmp";
        await fs.copyFile(mmdbPath, tempDest);
        await fs.rename(tempDest, dest);

        // remove the top-level extracted release directory (e.g. GeoLite2-Country_YYYYMMDD)
        const rel = path.relative(outDir, mmdbPath);
        const top = rel.split(path.sep)[0];
        if (top && top !== "" && top !== path.basename(dest)) {
            const topDir = path.join(outDir, top);
            try {
                await fs.rm(topDir, { recursive: true, force: true });
            } catch (e) {
                // non-fatal
            }
        }

        // remove temporary tarball
        try {
            await fs.rm(tmpFile, { force: true });
        } catch (e) {
            // ignore
        }

        return dest;
    }

    const files = await fs.readdir(outDir, { withFileTypes: true });
    for (const f of files) {
        if (f.isDirectory()) {
            const candidate = path.join(outDir, f.name, "GeoLite2-Country.mmdb");
            try {
                await fs.access(candidate);
                return await installAndCleanup(candidate);
            } catch (e) {
                // not found in this dir, continue
            }
        }
    }

    // fallback: scan recursively for .mmdb
    async function findRec(dir: string): Promise<string | null> {
        const ents = await fs.readdir(dir, { withFileTypes: true });
        for (const e of ents) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) {
                const r = await findRec(p);
                if (r) return r;
            } else if (e.isFile() && e.name.endsWith(".mmdb")) {
                return p;
            }
        }
        return null;
    }

    const found = await findRec(outDir);
    if (found) {
        return await installAndCleanup(found);
    }

    throw new Error("Could not find .mmdb file after extracting");
}
