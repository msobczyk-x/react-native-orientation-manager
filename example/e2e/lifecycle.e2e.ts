import { MASKS, PLATFORM, expectedInterface } from './expectations';
import {
  expectInterface,
  expectLocked,
  expectRow,
  readInterface,
  suite,
  tap,
  unlockedNow,
} from './helpers';

const BUNDLE_ID = 'orientationmanager.example';

suite('lifecycle', (it, platform) => {
  const unlocked = PLATFORM[platform].unlocked('portrait');

  it('getters agree with the hooks unlocked', async (ctx) => {
    await tap(ctx, 'read-getters');
    await expectRow(ctx, 'getters', `Getters: ${unlocked}|portrait|none`);
  });

  for (const mask of MASKS) {
    it(`getters agree with the hooks under ${mask}`, async (ctx) => {
      await tap(ctx, mask);
      await expectLocked(ctx, mask);
      await expectInterface(
        ctx,
        expectedInterface(platform, mask, 'portrait', unlocked)
      );
      const shown = await readInterface(ctx);
      await tap(ctx, 'read-getters');
      await expectRow(ctx, 'getters', `Getters: ${shown}|portrait|${mask}`);
    });
  }

  it('a lock survives a JS reload and unlock() still clears it', async (ctx) => {
    await tap(ctx, 'landscape-right');
    await expectInterface(ctx, { exact: 'landscape-right' });
    await tap(ctx, 'reload-js');
    await expectRow(ctx, 'getters', 'Getters: -');
    await expectLocked(ctx, 'landscape-right');
    await expectInterface(ctx, { exact: 'landscape-right' });
    await tap(ctx, 'unlock');
    await expectLocked(ctx, null);
    await expectInterface(ctx, { exact: unlockedNow(ctx, 'portrait') });
  });

  it('a JS reload unmounts a screen lock, which releases it', async (ctx) => {
    await tap(ctx, 'mount-a');
    await expectLocked(ctx, 'landscape-right');
    await expectInterface(ctx, { exact: 'landscape-right' });
    await tap(ctx, 'reload-js');
    await expectRow(ctx, 'getters', 'Getters: -');
    await expectLocked(ctx, null);
    await expectInterface(ctx, { exact: unlockedNow(ctx, 'portrait') });
  });

  it('a relaunched app starts unlocked', async (ctx) => {
    await tap(ctx, 'landscape-left');
    await expectLocked(ctx, 'landscape-left');
    await ctx.device.openApp(BUNDLE_ID, { relaunch: true });
    await expectLocked(ctx, null);
    await expectInterface(ctx, { exact: unlockedNow(ctx, 'portrait') });
  });

  if (platform === 'ios') {
    it('isAutoRotateEnabled() is always true on iOS', async (ctx) => {
      await tap(ctx, 'refresh-auto-rotate');
      await expectRow(ctx, 'auto-rotate', 'Auto-rotate: true');
    });
  }
});
