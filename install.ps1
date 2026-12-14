# Installs or updates Refined AzDO in ~\refined-azdo, from the latest release.

# `iex` runs this in the caller's session, so the block keeps these variables out of it.
& {
	$ErrorActionPreference = 'Stop'
	# The progress bar makes downloads much slower in Windows PowerShell 5.1.
	$ProgressPreference = 'SilentlyContinue'

	# The browser gives an unpacked extension its ID from this path. In another folder its settings start empty.
	$dir = Join-Path $HOME 'refined-azdo'
	$zip = Join-Path ([IO.Path]::GetTempPath()) "refined-azdo-$([Guid]::NewGuid()).zip"

	$release = Invoke-RestMethod https://api.github.com/repos/cmglezpdev/azdo-browser-extension/releases/latest
	$asset = $release.assets | Where-Object name -like '*-chrome.zip'
	if (-not $asset) { throw "Release $($release.tag_name) has no zip of the extension." }

	$next = 'Open chrome://extensions, turn on Developer mode, click Load unpacked and choose that folder.'
	if (Test-Path (Join-Path $dir 'manifest.json')) {
		$next = "Click the reload arrow on the extension's card in chrome://extensions, then reload the Azure DevOps tab."
	}

	Write-Host "Downloading Refined AzDO $($release.tag_name.TrimStart('v'))"
	try {
		Invoke-RestMethod $asset.browser_download_url -OutFile $zip
		# Files that only the old version had stay in the folder. The browser does not load them.
		Expand-Archive $zip $dir -Force
	} finally {
		Remove-Item $zip -ErrorAction Ignore
	}

	Write-Host "Installed in $dir"
	Write-Host $next
}
