const assert = require("node:assert/strict");
const test = require("node:test");
const { fetchGitHubImage, parseGitHubImage } = require("../github-images");

const image = "https://github.com/example/project/blob/main/docs/my%20diagram.png?raw=true";
const asset = {
    url: "https://api.github.com/repos/example/project/contents/docs/my%20diagram.png?ref=main",
    mime: "image/png"
};

test("normalizes supported GitHub repository image URLs", () => {
    assert.deepEqual(parseGitHubImage(image), asset);
    assert.deepEqual(parseGitHubImage("https://github.com/example/project/raw/main/docs/my%20diagram.png"), asset);
    assert.deepEqual(parseGitHubImage("https://raw.githubusercontent.com/example/project/main/docs/my%20diagram.png"), asset);
    assert.deepEqual(parseGitHubImage(asset.url), asset);
    const withSlash = parseGitHubImage("https://api.github.com/repos/example/project/contents/docs/diagram.svg?ref=feature%2Fdocs");
    assert.equal(new URL(withSlash.url).searchParams.get("ref"), "feature/docs");
    assert.equal(withSlash.mime, "image/svg+xml");
});

test("ignores unsupported hosts, schemes, credentials, and paths", () => {
    for (const source of [
        "http://github.com/example/project/blob/main/image.png",
        "https://github.com.example.net/example/project/blob/main/image.png",
        "https://example@github.com/example/project/blob/main/image.png",
        "https://github.com:444/example/project/blob/main/image.png",
        "https://github.com/example/project/blob/main/file.html",
        "https://github.com/example/project/blob/main/encoded%2Fimage.png"
    ]) {
        assert.equal(parseGitHubImage(source), undefined);
    }
});

test("requests a raw GitHub image with a read-only HTTP operation", async () => {
    const result = await fetchGitHubImage(asset, "test-token", async (url, options) => {
        assert.equal(url.href, asset.url);
        assert.equal(options.method, "GET");
        assert.equal(options.redirect, "error");
        assert.equal(options.headers.Authorization, "Bearer test-token");
        return new Response(Uint8Array.of(1, 2, 3), {
            headers: { "content-type": "application/vnd.github.raw+json; charset=utf-8" }
        });
    });
    assert.equal(result, "data:image/png;base64,AQID");
});

test("never sends the token to other origins", async () => {
    const fetcher = () => assert.fail("No request should be sent");
    assert.equal(await fetchGitHubImage({ ...asset, url: "https://example.net/repos/a/b/contents/a.png" }, "test-token", fetcher), undefined);
    assert.equal(await fetchGitHubImage(asset, "", fetcher), undefined);
});

test("ignores failed, oversized, empty, and non-image responses", async () => {
    for (const response of [
        new Response("access denied", { status: 403 }),
        new Response("not an image", { headers: { "content-type": "text/html" } }),
        new Response("too large", { headers: { "content-type": "image/png", "content-length": String(9 * 1024 * 1024) } }),
        new Response(null, { headers: { "content-type": "image/png" } })
    ]) {
        assert.equal(await fetchGitHubImage(asset, "test-token", async () => response), undefined);
    }
});
