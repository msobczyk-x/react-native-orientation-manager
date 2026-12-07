import { expect, test } from '@jest/globals';

const withOrientationManager = require('../../app.plugin.js');

const manifest = () => ({
  manifest: {
    application: [
      {
        $: { 'android:name': '.MainApplication' },
        activity: [
          {
            '$': { 'android:name': '.MainActivity' },
            'intent-filter': [
              {
                action: [
                  { $: { 'android:name': 'android.intent.action.MAIN' } },
                ],
                category: [
                  { $: { 'android:name': 'android.intent.category.LAUNCHER' } },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
});

async function prebuild(props: unknown) {
  const config = withOrientationManager({ name: 'app', slug: 'app' }, props);
  const run = (platform: string, mod: string, modResults: unknown) =>
    config.mods?.[platform]?.[mod]?.({ ...config, modResults, modRequest: {} });
  const plist = await run('ios', 'infoPlist', {
    UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait'],
  });
  const android = await run('android', 'manifest', manifest());
  return {
    plist: plist?.modResults,
    screenOrientation:
      android?.modResults.manifest.application[0].activity[0].$[
        'android:screenOrientation'
      ],
  };
}

test('without options the plugin leaves native config alone', async () => {
  expect(await prebuild(undefined)).toEqual({
    plist: undefined,
    screenOrientation: undefined,
  });
});

test('sets the unlocked orientations on iPhone, iPad and Android', async () => {
  const landscape = [
    'UIInterfaceOrientationLandscapeLeft',
    'UIInterfaceOrientationLandscapeRight',
  ];
  expect(await prebuild({ orientation: 'landscape' })).toEqual({
    plist: {
      'UISupportedInterfaceOrientations': landscape,
      'UISupportedInterfaceOrientations~ipad': landscape,
    },
    screenOrientation: 'userLandscape',
  });
});

test('rejects an unknown orientation at prebuild', () => {
  expect(() =>
    withOrientationManager(
      { name: 'app', slug: 'app' },
      { orientation: 'sideways' }
    )
  ).toThrow(/unknown orientation 'sideways'/);
});
