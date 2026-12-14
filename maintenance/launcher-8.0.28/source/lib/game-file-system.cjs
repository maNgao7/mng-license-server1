'use strict';

// Game packages may contain other Electron applications. Their .asar files
// belong to the installation on disk and must be checked as ordinary files.
module.exports = process.versions.electron ? require('original-fs') : require('node:fs');
