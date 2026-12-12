"use strict";

const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const MAX_CACHE_ENTRIES = 32;
const checksumCache = new Map();
const inFlightChecksums = new Map();

function getFileIdentity(stat) {
    return [
        stat.dev,
        stat.ino,
        stat.size,
        stat.mtimeMs,
        stat.ctimeMs
    ].join(":");
}

function invalidateFileSha256(filePath) {
    const resolvedPath = path.resolve(filePath);

    checksumCache.delete(resolvedPath);
    inFlightChecksums.delete(resolvedPath);
}

async function getFileSha256(filePath) {
    const resolvedPath = path.resolve(filePath);
    const startedAt = process.hrtime.bigint();
    const pathStat = await fs.stat(resolvedPath);
    const identity = getFileIdentity(pathStat);

    const cached = checksumCache.get(resolvedPath);

    if (cached && cached.identity === identity) {
        checksumCache.delete(resolvedPath);
        checksumCache.set(resolvedPath, cached);

        console.log("[Temporal cache SHA-256] Cache hit", {
            file: path.basename(resolvedPath),
            sizeMB: Number(
                (pathStat.size / (1024 * 1024)).toFixed(2)
            )
        });

        return cached.checksum;
    }

    const inFlight = inFlightChecksums.get(resolvedPath);

    if (inFlight && inFlight.identity === identity) {
        console.log("[Temporal cache SHA-256] In-flight hit", {
            file: path.basename(resolvedPath)
        });

        return inFlight.promise;
    }

    checksumCache.delete(resolvedPath);
    let entry;
    const promise = (async () => {
        const hash = crypto.createHash("sha256");
        const file = await fs.open(resolvedPath, "r");

        try {
            const openedBefore = await file.stat();

            if (getFileIdentity(openedBefore) !== identity) {
                throw new Error(
                    "File changed before SHA-256 calculation"
                );
            }

            const buffer = Buffer.alloc(1024 * 1024);
            let position = 0;

            while (true) {
                const { bytesRead } = await file.read(
                    buffer,
                    0,
                    buffer.length,
                    position
                );

                if (bytesRead === 0) break;

                hash.update(buffer.subarray(0, bytesRead));
                position += bytesRead;
            }

            const openedAfter = await file.stat();
            const pathAfter = await fs.stat(resolvedPath);

            if (
                getFileIdentity(openedBefore) !==
                    getFileIdentity(openedAfter) ||
                getFileIdentity(openedAfter) !==
                    getFileIdentity(pathAfter)
            ) {
                throw new Error(
                    "File changed during SHA-256 calculation"
                );
            }

            const checksum = hash.digest("hex");
            if (inFlightChecksums.get(resolvedPath) === entry) {
                checksumCache.set(resolvedPath, {
                    identity,
                    checksum
                });

                while (checksumCache.size > MAX_CACHE_ENTRIES) {
                    const oldestPath =
                        checksumCache.keys().next().value;

                    checksumCache.delete(oldestPath);
                }
            }
            const elapsedMs =
                Number(process.hrtime.bigint() - startedAt) / 1e6;

            console.log("[Temporal cache SHA-256]", {
                file: path.basename(resolvedPath),
                sizeMB: Number(
                    (pathStat.size / (1024 * 1024)).toFixed(2)
                ),
                elapsedMs: Number(elapsedMs.toFixed(2))
            });

            return checksum;
        } finally {
            await file.close();
        }
    })();

    entry = { identity, promise };
    inFlightChecksums.set(resolvedPath, entry);

    try {
        return await promise;
    } finally {
        if (inFlightChecksums.get(resolvedPath) === entry) {
            inFlightChecksums.delete(resolvedPath);
        }
    }
}

module.exports = {
    getFileSha256,
    invalidateFileSha256
};
