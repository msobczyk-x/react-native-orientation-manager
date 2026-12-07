// @ts-check
const {
  AndroidConfig,
  createRunOncePlugin,
  withAndroidManifest,
  withInfoPlist,
} = require('expo/config-plugins');

const pkg = require('./package.json');

const PORTRAIT = 'UIInterfaceOrientationPortrait';
const UPSIDE_DOWN = 'UIInterfaceOrientationPortraitUpsideDown';
const LEFT = 'UIInterfaceOrientationLandscapeLeft';
const RIGHT = 'UIInterfaceOrientationLandscapeRight';

/**
 * Android uses `user*` values so an unlocked app honors the system auto-rotate toggle.
 * @type {Record<string, { ios: string[]; android: string }>}
 */
const MASKS = {
  'portrait': { ios: [PORTRAIT], android: 'portrait' },
  'portrait-upside-down': { ios: [UPSIDE_DOWN], android: 'reversePortrait' },
  'landscape': { ios: [LEFT, RIGHT], android: 'userLandscape' },
  'landscape-left': { ios: [LEFT], android: 'reverseLandscape' },
  'landscape-right': { ios: [RIGHT], android: 'landscape' },
  'all-but-upside-down': { ios: [PORTRAIT, LEFT, RIGHT], android: 'user' },
  'all': { ios: [PORTRAIT, UPSIDE_DOWN, LEFT, RIGHT], android: 'fullUser' },
};

/**
 * @param {{ orientation?: string } | void} props
 * @returns {{ ios: string[]; android: string } | null}
 */
function resolveMask(props) {
  const orientation = props?.orientation;
  if (orientation === undefined) return null;
  const mask = MASKS[orientation];
  if (!mask) {
    throw new Error(
      `${pkg.name}: unknown orientation '${orientation}'. Use one of: ${Object.keys(MASKS).join(', ')}`
    );
  }
  return mask;
}

/** @type {import('expo/config-plugins').ConfigPlugin<{ orientation?: string } | void>} */
const withOrientationManager = (config, props) => {
  const mask = resolveMask(props);
  if (!mask) return config;

  config = withInfoPlist(config, (mod) => {
    mod.modResults.UISupportedInterfaceOrientations = mask.ios;
    mod.modResults['UISupportedInterfaceOrientations~ipad'] = mask.ios;
    return mod;
  });

  return withAndroidManifest(config, (mod) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(
      mod.modResults
    );
    activity.$['android:screenOrientation'] = mask.android;
    return mod;
  });
};

module.exports = createRunOncePlugin(
  withOrientationManager,
  pkg.name,
  pkg.version
);
