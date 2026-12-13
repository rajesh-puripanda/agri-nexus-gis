"use strict";

const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const {
    getFileSha256
} = require("../../cropIntelligence/cropConditionFileChecksumCacheService");
const CACHE_SCHEMA_VERSION = 1;

const CACHE_DIRECTORY = path.resolve(
    __dirname,
    "../../../../data/remote-sensing/temporal-analysis/observation-statistics"
);

function stableStringify(value) {
    if (Array.isArray(value)) {
        return `[${value.map(item =>
            item === undefined ? "null" : stableStringify(item)
        ).join(",")}]`;
    }

    if (value && typeof value === "object") {
        return `{${Object.keys(value)
            .filter(key => value[key] !== undefined)
            .sort()
            .map(key =>
                `${JSON.stringify(key)}:${stableStringify(value[key])}`
            )
            .join(",")}}`;
    }

    return JSON.stringify(value);
}

function isValidStatistics(statistics) {
    return Boolean(
        statistics &&
        Number.isSafeInteger(statistics.validPixelCount) &&
        statistics.validPixelCount > 0 &&
        Number.isSafeInteger(statistics.noDataPixelCount) &&
        statistics.noDataPixelCount >= 0 &&
        Number.isSafeInteger(statistics.outOfRangePixelCount) &&
        statistics.outOfRangePixelCount >= 0 &&
        Number.isFinite(statistics.minimum) &&
        Number.isFinite(statistics.maximum) &&
        Number.isFinite(statistics.mean) &&
        statistics.minimum <= statistics.maximum
    );
}

async function createPublishedIndexObservationStatisticsCacheIdentity({
    rasterPath,
    identity
}) {
    if (
        typeof rasterPath !== "string" ||
        !rasterPath.trim() ||
        !identity ||
        typeof identity !== "object" ||
        Array.isArray(identity)
    ) {
        throw new TypeError("A rasterPath and identity object are required.");
    }

    const stat = await fsp.stat(rasterPath);

    if (!stat.isFile()) {
        throw new Error("Observation source raster is not a file.");
    }

    const source = {
        sha256: await getFileSha256(rasterPath),
        byteLength: stat.size
    };

    const completeIdentity = {
        cacheSchemaVersion: CACHE_SCHEMA_VERSION,
        source,
        ...identity
    };

    const cacheKey = crypto
        .createHash("sha256")
        .update(stableStringify(completeIdentity))
        .digest("hex");

    return {
        cacheKey,
        identity: completeIdentity
    };
}

async function readPublishedIndexObservationStatisticsCache({
    cacheKey,
    identity
}) {
    if (
        typeof cacheKey !== "string" ||
        !/^[a-f0-9]{64}$/.test(cacheKey)
    ) {
        return null;
    }

    const cachePath = path.join(
        CACHE_DIRECTORY,
        `${cacheKey}.json`
    );

    try {
        const content = await fsp.readFile(cachePath, "utf8");
        const cached = JSON.parse(content);

        if (
            cached.schemaVersion !== CACHE_SCHEMA_VERSION ||
            stableStringify(cached.identity) !== stableStringify(identity) ||
            !isValidStatistics(cached.statistics)
        ) {
            return null;
        }

        return cached.statistics;
    } catch (error) {
        if (
            error.code === "ENOENT" ||
            error instanceof SyntaxError
        ) {
            return null;
        }

        throw error;
    }
}

async function writePublishedIndexObservationStatisticsCache({
    cacheKey,
    identity,
    statistics
}) {
    if (
        typeof cacheKey !== "string" ||
        !/^[a-f0-9]{64}$/.test(cacheKey) ||
        !isValidStatistics(statistics)
    ) {
        throw new TypeError("Invalid observation statistics cache entry.");
    }

    await fsp.mkdir(CACHE_DIRECTORY, { recursive: true });

    const cachePath = path.join(
        CACHE_DIRECTORY,
        `${cacheKey}.json`
    );

    const temporaryPath = `${cachePath}.${process.pid}.${crypto.randomUUID()}.tmp`;

    const content = JSON.stringify({
        schemaVersion: CACHE_SCHEMA_VERSION,
        identity,
        statistics
    });

    try {
        await fsp.writeFile(temporaryPath, content, {
            encoding: "utf8",
            flag: "wx"
        });

        await fsp.rename(temporaryPath, cachePath);
    } finally {
        await fsp.rm(temporaryPath, { force: true }).catch(() => {});
    }
}

module.exports = {
    CACHE_SCHEMA_VERSION,
    createPublishedIndexObservationStatisticsCacheIdentity,
    readPublishedIndexObservationStatisticsCache,
    writePublishedIndexObservationStatisticsCache
};