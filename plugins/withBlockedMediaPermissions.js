const { AndroidConfig } = require('expo/config-plugins');

/**
 * Force these permissions out of the merged AndroidManifest with tools:node="remove".
 * Filtering them out of the array is not enough: library manifests (expo-screen-capture,
 * expo-image-picker) add them back during the Gradle merge, and Play rejects the build.
 * This plugin is listed last so nothing re-adds the permissions after it runs.
 */
const BLOCKED_MEDIA_PERMISSIONS = [
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
];

function withBlockedMediaPermissions(config) {
  return AndroidConfig.Permissions.withBlockedPermissions(config, BLOCKED_MEDIA_PERMISSIONS);
}

module.exports = withBlockedMediaPermissions;
