# Refined AzDO

A browser extension that improves the pull request and file pages of Azure DevOps, in the spirit of Refined GitHub. It works on `dev.azure.com` and `*.visualstudio.com`, in Brave, Chrome, Edge and other Chromium browsers.

It is not affiliated with Microsoft.

## Features

### Pull request list

| Feature | Description |
| --- | --- |
| **Open comments by author** | Each row shows who wrote the open comments and how many each person has. Your own comments count as notes, so you can tell a reminder from a review. |
| **Comment preview** | Hover the count to read the open comments, grouped by author. Each one shows its file, line and age, and links to its thread. |
| **Filters** | Four more fields in the filter bar of **Mine** and **Active**: tags, open comments from other people, conflicts and last update. On **Active** a filter looks at every open pull request, not only the first page. It stays on when you open a pull request and come back. |
| **Tabs for your own pull requests** | On **Mine**, your section gets tabs for the ones with open comments from other people and the ones with conflicts, with their counts. |
| **Stacked pull requests** | `after !123` means the pull request builds on !123. Hover it to see how many commits the branch is behind. |

### Pull request page

| Feature | Description |
| --- | --- |
| **Active comments first** | Opens the discussion on **Active comments**. It stays on **Show everything** when there are none. |
| **Copy the target branch** | Adds a copy button next to the target branch in the header. |
| **Change the target branch** | Search for a branch and confirm, without leaving the header. |
| **Close bot summaries** | Closes a review bot's "has reviewed your changes" and summary comments, with an undo. It never closes a finding, and never closes again what you reopened. By default it acts only on pull requests you created. |
| **Merge order** | Shows the open pull requests tied to this one, in the order to merge them. It says how each one is tied to yours and how many commits you are behind. |
| **Waiting on** | A section in the sidebar lists the pull requests that this one waits on, with their live status, also when they are in another organization. A pull request that its author links to, in the description or in a comment, is in the list by itself, and leaves it when the link goes. Add any other one with its link or with `!123`. One that you remove stays out. |
| **Prompt for a failing build** | **Copy prompt** copies the errors of the failing build, ready to paste into a coding agent. |
| **Prompt for the comments** | Copies every active comment from other people with its file, line, replies and link. Each open comment also has its own copy button. |
| **Prompt for the conflicts** | Copies the files in conflict and what each branch did to them. |

### Files tab

| Feature | Description |
| --- | --- |
| **Browse the whole repository** | Switch the tree from **Changes** to **Repository** to see every file. Files that the pull request did not change open in a viewer. |
| **Search all files** | Find any file in the repository by part of its name or path. |
| **Hide tests** | Hides test files from the tree. The patterns are yours to edit. |
| **Changes from other pull requests** | When another open pull request is merged into yours, its files carry its number and its lines are marked. |
| **Only my changes** | Hides the files that came from those other pull requests. |
| **Blame on click** | Click a line to see who last changed it, when, and in which pull request. Orange means over a year ago. Blame follows moved files. |

### File and folder icons

| Feature | Description |
| --- | --- |
| **Material icons** | Files and folders show their [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) icon, the same ones as in Material Icons for GitHub. They are in **Repos > Files** and in the changed files of pull requests, commits and branch comparisons. |

## Install

You need [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io). The extension is not in the Chrome Web Store.

```sh
git clone https://github.com/cmglezpdev/azdo-browser-extension.git
cd azdo-browser-extension
pnpm install
pnpm build
```

1. Open `brave://extensions`, `chrome://extensions` or `edge://extensions`, and turn on **Developer mode**.
2. Click **Load unpacked** and choose `.output/chrome-mv3`. In the macOS file dialog, press `Cmd+Shift+.` to see hidden folders.
3. Click the extension's icon to open its settings.

After a new build, click the reload arrow on the extension's card, then reload the Azure DevOps tab.

## Settings

| Setting | Description | Default |
| --- | --- | --- |
| **Bot names** | Display names of your review bots, one per line. | `Cursor` |
| **Close bot summary comments** | Only on your pull requests, on every one you open, or off. | Only on yours |
| **Show active comments first** | Opens the discussion on the active comments. | On |
| **Test files** | Patterns that **Hide tests** uses. | Common .NET and JavaScript names |
| **Prompts** | Edit, add or remove the prompts that the copy buttons fill in. | One of each kind |

## Privacy

The extension talks only to Azure DevOps, with the session of your browser. It has no server and no tracking. Your settings are in the browser's own sync storage.

What you add to **Waiting on** or remove from it is saved in a comment on the pull request, so everybody who can read it sees it. A pull request that is linked but removed is crossed out there. The comment holds their repository names, numbers and links, never their titles. When one of them is in another organization, the extension reads it from there, with your sign-in to that organization.

## Status

This is an early version. The browser tests run against live public Azure DevOps projects with nobody signed in. Actions that need an account, such as closing a comment, changing the target branch or saving the **Waiting on** list, are tested with simulated responses.

## Development

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts a browser with the extension and reloads it on change. |
| `pnpm typecheck` | Checks the types. |
| `pnpm test` | Runs the unit tests. |
| `pnpm e2e` | Builds the extension and runs the browser tests. |

See [AGENTS.md](AGENTS.md) for the layout and the rules of the code.

## License

[MIT](LICENSE)

The file and folder icons come from [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme), also under the MIT license.
