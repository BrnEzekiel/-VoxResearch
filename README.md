# VoxResearch for Confluence

Live, cited AI web research inside Confluence Cloud — built on **Atlassian Forge** for **Codegeist 2026**.

VoxResearch embeds Meta's `muse-spark-1.3` model with `web_search` grounding directly into Confluence pages, highlighted-text context menus, a Rovo agent, and a Rovo MCP server tool so teams can verify facts, summarize pages, and insert cited answers without leaving the editor.

## Features

- **In-page Confluence Macro (`/voxresearch`)**: Ask questions and get answers rendered with headings, blockquotes, lists, tables, bold text, clickable links, and numbered web source citations.
- **Follow-up Context**: Ask follow-up questions grounded in the previous question and answer.
- **Multilingual & Length Controls**: Choose an answer language (`English`, `Swahili`, `French`, `Spanish`, `German`, `Arabic`, `Hindi`) and length (`Brief` under 150 words or `Detailed` under 350 words).
- **Page-aware Suggestions**: Generates starter questions from keywords in the current page's title and body.
- **Summarize & Insert**: One-click page summarization (`pageGet`) and insertion of formatted Q&A blocks into the Confluence page (`pageAppend`).
- **Selection Context Menu**: Highlight text on any Confluence page and choose **Explain**, **Fact-check**, or **Simplify** from `VoxResearch selection`.
- **Persistence & Recent Questions**: Saves the latest answer per macro instance (`macroSave` / `macroLoad`) and tracks recent questions (`recentList` / `recentAdd`) in Forge KVS.
- **Two-tier Caching**:
  - Browser `localStorage` cache (7-day TTL, up to 50 entries) for instant repeat lookups.
  - Shared Forge KVS cache (7-day TTL) across the site — answers without citations are never cached.
- **Rate Guards**: 4-second per-macro burst cooldown and a 60 requests/hour installation-wide cap on live generation.
- **Rovo Agent & MCP**: Exposes the same web-research action to **VoxResearch Agent** (`rovo:agent`) and external/agent clients via **VoxResearch MCP** (`rovo:mcp`).

## Architecture & Forge Modules

Defined in [`manifest.yml`](manifest.yml) (runtime: `nodejs24.x`, `256 MB`, `arm64`):

| Module Type | Key | Purpose |
| --- | --- | --- |
| `macro` | `voxresearch-macro` | **VoxResearch Assistant** Custom UI macro |
| `macro` | `voxresearch-macro-lower` | Lowercase **voxresearch assistant** alias |
| `confluence:contextMenu` | `voxresearch-selection` | **VoxResearch selection** dialog for highlighted text |
| `rovo:agent` | `voxresearch-agent` | **VoxResearch Agent** using `voxresearch-research` |
| `rovo:mcp` | `voxresearch-mcp` | **VoxResearch MCP** exposing `voxresearch-research` |
| `action` | `voxresearch-research` | Reusable live web-search action (`query`, optional `context`) |
| `function` | `resolver` | Backend resolver handler (`src/index.js:handler`) |
| `function` | `researchActionFn` | Action handler (`src/index.js:researchAction`) |

### Permissions & Egress

- **Scopes**: `read:page:confluence`, `write:page:confluence`, `storage:app`
- **External fetch**: `https://api.meta.ai` (`inScopeEUD: true`, structured egress entry)

> **Note on `app.rovo` (due 5 Jan 2027):** Atlassian's server-side linter warns that `app.rovo` will be required for `rovo:mcp` modules starting 5 Jan 2027. As of `@forge/cli@16.2.0` (`@forge/manifest@13.11.0`), the local schema still rejects `app.rovo` with `valid-document-required`, so it is intentionally omitted until Atlassian publishes the updated CLI schema.

## Project Structure

```text
.
├── manifest.yml                 # Forge app modules, permissions, runtime & app ID
├── package.json                 # Backend Forge dependencies (@forge/api, @forge/kvs, @forge/resolver)
├── src/
│   └── index.js                 # Resolvers, Meta API client, caching, rate limits, Rovo action
└── static/
    └── voxresearch-ui/          # Custom UI React frontend
        ├── package.json         # Frontend dependencies (@forge/bridge, react, @atlaskit/css-reset)
        ├── public/
        │   ├── icon.svg         # App/macro icon
        │   └── index.html       # HTML shell
        └── src/
            ├── App.js           # Macro UI, context-menu dialog, markdown renderer, local cache
            └── index.js         # React entry point
```

## Prerequisites

- **Node.js** `^22.23.4`, `^24.22.1`, or `>=26.12.1` (required by `@forge/cli@16.x`)
- **Atlassian Forge CLI** (`npm install -g @forge/cli`) logged in via `forge login`
- An Atlassian Confluence Cloud site (or provisioned Codegeist dev site)
- A Meta API key for `https://api.meta.ai/v1/responses`

## Setup & Deployment

1. **Install dependencies** (root and frontend):

   ```powershell
   npm install
   cd static/voxresearch-ui
   npm install
   cd ../..
   ```

2. **Build the Custom UI frontend**:

   ```powershell
   cd static/voxresearch-ui
   npm run build
   cd ../..
   ```

3. **Configure the API key** in Forge environment variables (do not commit secrets):

   ```powershell
   forge variables set --encrypt META_API_KEY <your-meta-api-key>
   ```

4. **Validate and deploy**:

   ```powershell
   forge lint
   forge deploy
   ```

5. **Install onto your Confluence Cloud site**:

   ```powershell
   forge install --site <your-site>.atlassian.net --product confluence
   ```

   After updating `manifest.yml` scopes or egress, redeploy and upgrade the installation:

   ```powershell
   forge deploy
   forge install --upgrade --site <your-site>.atlassian.net --product confluence
   ```

## Usage

- **Macro**: Open any Confluence page, type `/voxresearch`, pick **VoxResearch Assistant**, and ask a question (or click a suggested prompt / **Summarize this page**).
- **Context Menu**: Highlight text on a published page, open the selection menu, choose **VoxResearch selection**, and select **Explain**, **Fact-check**, or **Simplify**.
- **Rovo Agent**: Open Rovo Chat, select **VoxResearch Agent**, and ask a research question to get a cited answer from live web search.
- **MCP**: Connect to **VoxResearch MCP** to invoke the `voxresearch-research` tool with `query` and optional `context`.

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `META_API_KEY` | Yes | Bearer token sent to `https://api.meta.ai/v1/responses` in [`src/index.js`](src/index.js) |

## License

MIT
