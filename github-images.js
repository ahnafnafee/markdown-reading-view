const { extname } = require("node:path");

const imageTypes = new Map([
    [".png", "image/png"], [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"],
    [".gif", "image/gif"], [".webp", "image/webp"], [".avif", "image/avif"],
    [".svg", "image/svg+xml"], [".bmp", "image/bmp"], [".ico", "image/x-icon"]
]);
const maxImageBytes = 8 * 1024 * 1024;

function parseGitHubImage(source) {
    if (typeof source !== "string" || !source.startsWith("https://")) {
        return;
    }

    try {
        const url = new URL(source);
        if (url.port || url.username || url.password) {
            return;
        }
        const parts = url.pathname.slice(1).split("/").map(decodeURIComponent);
        let owner, repo, ref, path;
        if (url.hostname === "github.com" && ["blob", "raw"].includes(parts[2])) {
            [owner, repo] = parts;
            [ref, ...path] = splitRef(parts.slice(3));
        } else if (url.hostname === "raw.githubusercontent.com") {
            [owner, repo] = parts;
            [ref, ...path] = splitRef(parts.slice(2));
        } else if (url.hostname === "api.github.com" && parts[0] === "repos" && parts[3] === "contents") {
            [, owner, repo, , ...path] = parts;
            ref = url.searchParams.get("ref");
        } else {
            return;
        }

        if (!owner || !/^[a-z0-9-]+$/i.test(owner) || !validPathPart(repo) ||
            !/^[a-z0-9_.-]+$/i.test(repo) || !path.length || !path.every(validPathPart)) {
            return;
        }

        const mime = imageTypes.get(extname(path.at(-1)).toLowerCase());
        if (!mime) {
            return;
        }

        const api = new URL("https://api.github.com");
        api.pathname = "/repos/" + owner + "/" + repo + "/contents/" + path.map(encodeURIComponent).join("/");
        if (ref) {
            if (/[\u0000-\u001f\u007f\\]/.test(ref)) {
                return;
            }
            api.searchParams.set("ref", ref);
        }
        return { url: api.href, mime };
    } catch {
        return;
    }
}

function validPathPart(part) {
    return part && part !== "." && part !== ".." && !/[/\\\u0000-\u001f\u007f]/.test(part);
}

function splitRef(parts) {
    if (parts[0] === "refs" && ["heads", "tags"].includes(parts[1]) && parts[2]) {
        return [parts.slice(0, 3).join("/"), ...parts.slice(3)];
    }
    return parts;
}

async function fetchGitHubImage(asset, token, fetcher = fetch) {
    const url = new URL(asset.url);
    if (url.origin !== "https://api.github.com" || url.username || url.password ||
        !/^\/repos\/[^/]+\/[^/]+\/contents\//.test(url.pathname) || !token) {
        return;
    }

    const response = await fetcher(url, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(12_000),
        headers: {
            Accept: "application/vnd.github.raw+json",
            Authorization: "Bearer " + token,
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "VSCode-Markdown-Reading-View"
        }
    });
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const isRawImage = type === "application/vnd.github.raw+json" || type === "application/octet-stream" || type?.startsWith("image/");
    if (!response.ok || Number(response.headers.get("content-length")) > maxImageBytes || !isRawImage) {
        await response.body?.cancel();
        return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
        return;
    }
    const buffers = [];
    let bytes = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) {
                break;
            }
            bytes += value.byteLength;
            if (bytes > maxImageBytes) {
                await reader.cancel();
                return;
            }
            buffers.push(value);
        }
    } finally {
        reader.releaseLock();
    }

    if (bytes === 0) {
        return;
    }
    return "data:" + asset.mime + ";base64," + Buffer.concat(buffers, bytes).toString("base64");
}

module.exports = { fetchGitHubImage, parseGitHubImage };
