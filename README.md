# Refined AzDO

A browser extension that improves the Azure DevOps pull request pages. It works in Brave, Chrome and Edge, on `dev.azure.com` and `*.visualstudio.com`.

## Install

```sh
pnpm install
pnpm build
```

1. Open `brave://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose `.output/chrome-mv3`. In the macOS file dialog, press `Cmd+Shift+.` to see hidden folders.
3. Click the extension's icon to open its settings.

After a new build, click the reload arrow on the extension's card, then reload the Azure DevOps tab.

## What it does

**Pull request list**

- Shows who wrote the open comments and how many each has. Your own comments count as notes.
- Hover the count to read the comments. Each one links to its thread.
- `after !123` means the PR builds on !123. Hover it to see whether the branch is behind.

**Pull request page**

- Opens the discussion on **Active comments**. It stays on **Show everything** when there are none.
- Copies or changes the target branch from the header.
- Closes a review bot's "has reviewed your changes" and PR summary comments, with an undo. It never closes a finding, and never closes again what you reopened.
- Shows the order in which to merge a stack of PRs, and how each one is tied to yours.
- **Copy prompt** gives a prompt with the failing build's errors or all open comments. Each comment has its own copy button too.

**Files tab**

- **Repository** shows every file, with a fuzzy search. Files that the PR did not change open in a viewer.
- Hides test files.
- Names the files and marks the lines that came from another open PR merged into yours, and can hide those files.
- Click a line to see who last changed it, when, and in which PR. Orange means over a year ago. Blame follows moved files.

## Settings

Names of the review bots, which PRs to close their comments on, the default comment filter, the test file patterns, and the prompts.

## Privacy

The extension talks only to Azure DevOps, with the session of your browser. It has no server and no tracking.

## Development

See [AGENTS.md](AGENTS.md).
