#!/bin/sh
# Installs or updates Refined AzDO in ~/refined-azdo, from the latest release.
set -eu

repo=https://github.com/cmglezpdev/azdo-browser-extension
# The browser gives an unpacked extension its ID from this path. In another folder its settings start empty.
dir=$HOME/refined-azdo

fail() {
	echo "install.sh: $1" >&2
	exit 1
}

# The shell runs this only after it has read the whole file, so a download that is cut off does nothing.
main() {
	command -v curl >/dev/null || fail "curl is not installed"
	command -v unzip >/dev/null || fail "unzip is not installed"

	url=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$repo/releases/latest")
	version=${url##*/v}
	case $version in
	'' | *[!0-9A-Za-z.+-]* | [!0-9]*) fail "could not find a release at $repo/releases" ;;
	esac

	zip=$(mktemp)
	trap 'rm -f "$zip"' EXIT
	trap 'exit 1' HUP INT TERM

	echo "Downloading Refined AzDO $version"
	curl -fsSL -o "$zip" "$repo/releases/download/v$version/azdo-browser-extension-$version-chrome.zip"
	unzip -tqq "$zip" || fail "the download is damaged; run this again"

	next="Open chrome://extensions, turn on Developer mode, click Load unpacked and choose that folder."
	if [ -e "$dir/manifest.json" ]; then
		next="Click the reload arrow on the extension's card in chrome://extensions, then reload the Azure DevOps tab."
	fi
	# Files that only the old version had stay in the folder. The browser does not load them.
	unzip -qo "$zip" -d "$dir"

	echo "Installed in $dir"
	echo "$next"
}

main
