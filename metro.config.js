const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// assets/dtc.db, the fault-code database, is bundled as an asset.
config.resolver.assetExts.push('db');

module.exports = config;
