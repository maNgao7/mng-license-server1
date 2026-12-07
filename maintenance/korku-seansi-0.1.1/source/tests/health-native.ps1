$ErrorActionPreference='Stop'
# Real native contact is required: direct Kill-only probes do not animate the catcher.
& (Join-Path $PSScriptRoot 'catch-native.ps1')
