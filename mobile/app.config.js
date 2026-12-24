/** What only Android needs, on top of app.json. */
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    adaptiveIcon: { ...config.android.adaptiveIcon, monochromeImage: "./assets/icon-themed.png" },
    // Templates ask for these, but nothing in the app uses them.
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ],
    // Firebase delivers the alerts. Its file is kept in the Expo account instead of the repo.
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
  },
});
