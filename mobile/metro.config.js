const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// The timer, planner, map and chart logic is shared with the website.
config.watchFolders = [path.resolve(__dirname, "../client/src/lib")];

module.exports = config;
