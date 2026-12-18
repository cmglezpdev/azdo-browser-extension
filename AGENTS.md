# Refined AzDO

A Chromium extension that improves the pull request and file pages of Azure DevOps. WXT, React 19, TypeScript.

## Commands

- `pnpm dev` starts a browser with the extension and reloads it on change.
- `pnpm typecheck`, `pnpm test` (unit), `pnpm e2e` (builds, then runs against live public Azure DevOps pages).
- Set `AZX_OUT_DIR` to build and test in another folder, for example when two checkouts run at once.

## Layout

| Path | Holds |
| --- | --- |
| `src/constants.ts` | Values that several layers share, or that name something outside the code: the hosts, the GitHub repo, our `data-azx-*` marks, time units. It imports nothing. |
| `src/domain/` | Pure logic with unit tests. No DOM, no fetch, no React. |
| `src/domain/bots.ts` | What we assume about the bots that review pull requests: their default names and their wording. Teach a new bot here. |
| `src/azdo/client.ts` | Every Azure DevOps call. Parses raw JSON into domain types here and nowhere else. |
| `src/azdo/history.ts` | Reads a file's history for blame, and follows it through moves. |
| `src/azdo/commitCache.ts` | Keeps the commits of open PRs between page loads. |
| `src/azdo/otherOrg.ts` | Reads pull requests of another organization through the service worker. Holds both ends of the message. |
| `src/azdo/queries.ts` | React Query hooks. The only cache in memory. Two features that need the same data use the same hook. |
| `src/app/` | Routing, settings, `features.ts` with the table of features, toasts, `dom.tsx` with `useAnchors` and `Slot`, `hiddenRows.ts` to hide rows of native lists, and `updates.ts`, which asks GitHub for a new version and marks the icon. The service worker imports `settings.ts` and `updates.ts`, so they stay free of React. |
| `src/bridge/` | The script in the page's own world, and the attributes and events it shares with the rest. |
| `src/features/<name>/` | One folder per feature, with its own CSS file. |
| `e2e/` | `harness.ts` loads the built extension and mocks signed-in calls. One spec per feature. |
| `store/` | The Chrome Web Store listing. `capture.ts` takes the screenshots and promo tiles into `images/` with `pnpm store-images`, from the e2e mocks. `listing.md` holds the texts. |
| `install.sh`, `install.ps1` | Install the latest release. The README runs them from `main`, and they find the zip by its name. If you rename the zip, change both. |

## Rules

- Every feature has a row in `src/app/features.ts`, which makes its setting and its switch. Only closing bot summaries has none, because its own setting has an Off. When a feature is off, it renders nothing and makes no calls of its own.
- Find page elements with `useAnchors(selector)` and render into the page with `<Slot>`. Azure DevOps re-renders at any time, and `Slot` puts itself back.
- A constant that one file uses stays in that file. It moves to `src/constants.ts` only when a second layer needs it, or when it names something outside the code. A new `data-azx-*` attribute goes in `MARK`, or in `ATTR` when the page script writes it.
- Prefer stable hooks for selectors, in this order: our `data-azx-*` attributes, `repos-*` classes, `__bolt-*` ids, roles. Never match on visible text that can be translated or change.
- If a selector matches nothing, the feature shows nothing. It never breaks the page.
- Take colors from the Azure DevOps CSS variables, so light and dark themes both work. Reuse its `bolt-button` classes for buttons. Prefix our own classes with `azx-`.
- The icon images are not in the repo. `wxt.config.ts` copies them from `material-icon-theme` into the build. To show one in our own UI, use `FileIcon`.
- A write to Azure DevOps reads the current state first, sends only the difference, and is safe to run twice.
- Automatic writes say what they did in a toast with an undo.
- Comments explain why, only where the code cannot.
- Commit subjects that start with `feat`, `fix` or `perf` go into the changelog, and the prefix decides the next version. Write them for people who use the extension.
- Never edit the version in `package.json` or `CHANGELOG.md` by hand. The Release workflow writes both.
