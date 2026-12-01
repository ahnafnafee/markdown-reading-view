# Markdown Reading View

Markdown Reading View gives VS Code’s built-in Markdown preview a centered reading column and a light theme by default. Use the button above the document to switch between light and dark.

## Install

Download the `.vsix` file from [Releases](https://github.com/ahnafnafee/markdown-reading-view/releases/latest). In VS Code, run **Extensions: Install from VSIX** and select the file.

The extension uses your existing Markdown font settings. Adjust `markdown.preview.fontFamily`, `markdown.preview.fontSize`, and `markdown.preview.lineHeight` in VS Code Settings.

## Private GitHub images

In a trusted workspace, run **Markdown Reading View: Authorize GitHub Images** and approve access through VS Code’s GitHub sign-in. Use a Markdown image link to a GitHub repository file.

```markdown
![System diagram](https://github.com/OWNER/REPOSITORY/blob/main/docs/diagram.png)
```

GitHub `blob`, `raw`, `raw.githubusercontent.com`, and repository contents API URLs are supported. Use a contents API URL with `?ref=` for branch names containing slashes. The account must have access to the repository. Images up to 8 MiB are fetched through the GitHub API and held in memory. The extension only makes read requests and keeps the token out of the preview.

## Development

Use Node.js 24 to run the tests and build an installable VSIX.

```sh
npm ci
npm test
npm run package:vsix
```

GitHub Actions builds and tests changes. A successful build on `main` publishes a GitHub release and VSIX when `package.json` has a new version. To install an update, download the newer VSIX from Releases and install it in VS Code.


## Troubleshooting

### Blank Mermaid diagrams

VS Code 1.121 and later include **Mermaid Markdown Features**. If a diagram
appears as blank space and **Markdown Preview Mermaid Support**
(`bierner.markdown-mermaid`) is also installed, the two renderers can conflict.
See the [VS Code release notes](https://code.visualstudio.com/updates/v1_121/#_mermaid-diagrams-in-markdown-preview-and-notebooks).

In Extensions, search for `@id:bierner.markdown-mermaid`. Open its gear menu
and choose **Disable (Workspace)**. Keep the built-in **Mermaid Markdown
Features** enabled, then reload the window and reopen the preview.

### Blank preview with a service-worker error

If VS Code displays a service-worker registration error in a blank preview, close all VS Code windows and start it again. This error can occur while VS Code is starting its webview. See the [upstream issue](https://github.com/microsoft/vscode/issues/335295).
