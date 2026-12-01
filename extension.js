const vscode = require("vscode");
const { fetchGitHubImage, parseGitHubImage } = require("./github-images");

const gitHubScopes = ["repo"];
const maxCacheEntries = 64;
const maxCacheCharacters = 32 * 1024 * 1024;

function activate(context) {
    const cache = new Map();
    let cacheCharacters = 0;
    let session;
    let pending = [];
    let draining = false;
    let generation = 0;
    let disposed = false;

    function refreshPreview() {
        return Promise.resolve(vscode.commands.executeCommand("markdown.preview.refresh")).catch(() => {});
    }

    function clear() {
        generation++;
        cache.clear();
        cacheCharacters = 0;
        session = undefined;
        pending = [];
    }

    async function drain() {
        if (draining) {
            return;
        }
        draining = true;
        let updated = false;
        try {
            while (pending.length && !disposed) {
                const batch = pending.splice(0, 4);
                session ??= Promise.resolve(vscode.authentication.getSession("github", gitHubScopes, { silent: true }))
                    .catch(() => undefined);
                const account = await session;
                await Promise.all(batch.map(async entry => {
                    if (entry.generation !== generation) {
                        return;
                    }
                    const data = account && await fetchGitHubImage(entry.asset, account.accessToken).catch(() => undefined);
                    if (entry.generation !== generation) {
                        return;
                    }
                    if (data && cacheCharacters + data.length <= maxCacheCharacters) {
                        entry.data = data;
                        cacheCharacters += data.length;
                        updated = true;
                    }
                    entry.expires = Date.now() + (entry.data ? 10 : 2) * 60_000;
                }));
            }
        } finally {
            draining = false;
        }
        if (updated && !disposed) {
            await refreshPreview();
        }
    }

    function resolveImage(src) {
        if (!vscode.workspace.isTrusted) {
            return;
        }
        const asset = parseGitHubImage(src);
        if (!asset) {
            return;
        }
        const now = Date.now();
        for (const [url, entry] of cache) {
            if (entry.expires <= now) {
                cacheCharacters -= entry.data?.length ?? 0;
                cache.delete(url);
            }
        }
        const cached = cache.get(asset.url);
        if (cached) {
            return cached.data;
        }
        if (cache.size < maxCacheEntries) {
            const entry = { asset, expires: Infinity, generation };
            cache.set(asset.url, entry);
            pending.push(entry);
            void drain().catch(() => clear());
        }
    }

    context.subscriptions.push(
        vscode.commands.registerCommand("markdownReadingView.authorizeGitHubImages", async () => {
            if (!vscode.workspace.isTrusted) {
                await vscode.window.showInformationMessage("Private GitHub images are available in trusted workspaces.");
                return;
            }
            const account = await vscode.authentication.getSession("github", gitHubScopes, { createIfNone: true });
            if (account) {
                clear();
                session = Promise.resolve(account);
                await refreshPreview();
            }
        }),
        vscode.authentication.onDidChangeSessions(event => {
            if (event.provider.id === "github") {
                clear();
                void refreshPreview();
            }
        }),
        vscode.workspace.onDidGrantWorkspaceTrust(() => void refreshPreview()),
        { dispose() { disposed = true; clear(); } }
    );

    return {
        extendMarkdownIt(markdown) {
            const renderImage = markdown.renderer.rules.image;
            markdown.renderer.rules.image = (tokens, index, options, environment, renderer) => {
                const token = tokens[index];
                const source = token.attrGet("src");
                const image = resolveImage(source);
                if (image) {
                    token.attrSet("src", image);
                    token.attrSet("data-src", source);
                }
                return renderImage(tokens, index, options, environment, renderer);
            };
            return markdown;
        }
    };
}

module.exports = { activate };
