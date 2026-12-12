"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const {
    getFileSha256,
    invalidateFileSha256
} = require("../services/cropIntelligence/cropConditionFileChecksumCacheService");

async function createFixture(t) {
    const directory = await fs.mkdtemp(
        path.join(os.tmpdir(), "agrinexus-checksum-")
    );

    t.after(async () => {
        await fs.rm(directory, {
            recursive: true,
            force: true
        });
    });

    return directory;
}

function expectedSha256(buffer) {
    return crypto
        .createHash("sha256")
        .update(buffer)
        .digest("hex");
}

test("calculates the correct SHA-256 checksum", async (t) => {
    const directory = await createFixture(t);
    const filePath = path.join(directory, "sample.tif");
    const content = Buffer.from("AgriNexus checksum test");

    await fs.writeFile(filePath, content);

    assert.equal(
        await getFileSha256(filePath),
        expectedSha256(content)
    );
});

test("reuses the checksum for an unchanged file", async (t) => {
    const directory = await createFixture(t);
    const filePath = path.join(directory, "unchanged.tif");

    await fs.writeFile(filePath, "unchanged raster");

    const first = await getFileSha256(filePath);
    const second = await getFileSha256(filePath);

    assert.equal(second, first);
});

test("recalculates the checksum after file modification", async (t) => {
    const directory = await createFixture(t);
    const filePath = path.join(directory, "modified.tif");

    await fs.writeFile(filePath, "original content");

    const original = await getFileSha256(filePath);

    await fs.writeFile(filePath, "modified content");

    const modified = await getFileSha256(filePath);

    assert.notEqual(modified, original);
    assert.equal(
        modified,
        expectedSha256(Buffer.from("modified content"))
    );
});

test("recalculates after explicit cache invalidation", async (t) => {
    const directory = await createFixture(t);
    const filePath = path.join(directory, "invalidated.tif");

    await fs.writeFile(filePath, "first content");

    const first = await getFileSha256(filePath);

    invalidateFileSha256(filePath);

    const second = await getFileSha256(filePath);

    assert.equal(second, first);
});

test("concurrent requests return the same checksum", async (t) => {
    const directory = await createFixture(t);
    const filePath = path.join(directory, "concurrent.tif");

    const content = Buffer.alloc(
        8 * 1024 * 1024,
        0x5a
    );

    await fs.writeFile(filePath, content);

    const results = await Promise.all(
        Array.from(
            { length: 12 },
            () => getFileSha256(filePath)
        )
    );

    assert.equal(
        new Set(results).size,
        1
    );

    assert.equal(
        results[0],
        expectedSha256(content)
    );
});

test("different files receive independent checksums", async (t) => {
    const directory = await createFixture(t);

    const firstPath = path.join(directory, "first.tif");
    const secondPath = path.join(directory, "second.tif");

    await fs.writeFile(firstPath, "first raster");
    await fs.writeFile(secondPath, "second raster");

    const [first, second] = await Promise.all([
        getFileSha256(firstPath),
        getFileSha256(secondPath)
    ]);

    assert.notEqual(first, second);
});
test("invalidation during hashing prevents stale cache repopulation", async (t) => {
    const directory = await createFixture(t);
    const filePath = path.join(directory, "inflight-invalidated.tif");
    const content = Buffer.alloc(1024 * 1024, 0x5a);

    await fs.writeFile(filePath, content);

    const originalOpen = fs.open;
    let releaseOpen;
    let notifyOpenStarted;
    let openCalls = 0;

    const openGate = new Promise((resolve) => {
        releaseOpen = resolve;
    });

    const openStarted = new Promise((resolve) => {
        notifyOpenStarted = resolve;
    });

    fs.open = async (...args) => {
        openCalls += 1;

        if (openCalls === 1) {
            notifyOpenStarted();
            await openGate;
        }

        return originalOpen(...args);
    };

    try {
        const firstPromise = getFileSha256(filePath);

        // Wait until the checksum is registered as in-flight.
        await openStarted;

        invalidateFileSha256(filePath);
        releaseOpen();

        const firstChecksum = await firstPromise;

        assert.equal(
            firstChecksum,
            expectedSha256(content)
        );

        // Must hash again because the invalidated result was not cached.
        const secondChecksum = await getFileSha256(filePath);

        assert.equal(secondChecksum, firstChecksum);
        assert.equal(openCalls, 2);
    } finally {
        releaseOpen();
        fs.open = originalOpen;
    }
});
