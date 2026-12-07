import {
  expectInterface,
  expectLocked,
  expectRow,
  suite,
  tap,
  unlockedNow,
  type Ctx,
} from './helpers';
import type { OrientationMask } from 'react-native-orientation-manager';

/** A, B, and the base lock in these tests each allow one orientation, so the interface shows exactly that one. */
async function expectEffective(ctx: Ctx, mask: OrientationMask | null) {
  await expectLocked(ctx, mask);
  await expectInterface(ctx, {
    exact:
      mask === null
        ? unlockedNow(ctx, 'portrait')
        : (mask as 'portrait' | 'landscape-left' | 'landscape-right'),
  });
}

suite('useOrientationLock stacking', (it) => {
  it('the latest mounted lock wins and unmounting restores the one before', async (ctx) => {
    await tap(ctx, 'portrait');
    await expectEffective(ctx, 'portrait');
    await tap(ctx, 'mount-a');
    await expectRow(ctx, 'screen-lock-a', 'Screen lock a: landscape-right');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'mount-b');
    await expectEffective(ctx, 'landscape-left');
    await tap(ctx, 'unmount-b');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'unmount-a');
    await expectEffective(ctx, 'portrait');
  });

  it('unmounting a lower lock keeps the top one', async (ctx) => {
    await tap(ctx, 'mount-a');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'mount-b');
    await expectEffective(ctx, 'landscape-left');
    await tap(ctx, 'unmount-a');
    await expectRow(ctx, 'screen-lock-b', 'Screen lock b: landscape-left');
    await expectEffective(ctx, 'landscape-left');
    await tap(ctx, 'unmount-b');
    await expectEffective(ctx, null);
  });

  it('changing a lower lock’s mask keeps its place under the top one', async (ctx) => {
    await tap(ctx, 'mount-a');
    await tap(ctx, 'mount-b');
    await expectEffective(ctx, 'landscape-left');
    await tap(ctx, 'a-to-portrait');
    await expectRow(ctx, 'screen-lock-a', 'Screen lock a: portrait');
    await expectEffective(ctx, 'landscape-left');
    await tap(ctx, 'unmount-b');
    await expectEffective(ctx, 'portrait');
  });

  it('changing the top lock’s mask applies at once', async (ctx) => {
    await tap(ctx, 'mount-a');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'a-to-portrait');
    await expectEffective(ctx, 'portrait');
    await tap(ctx, 'unmount-a');
    await expectEffective(ctx, null);
  });

  it('unlock() leaves a mounted screen lock active', async (ctx) => {
    await tap(ctx, 'portrait');
    await expectEffective(ctx, 'portrait');
    await tap(ctx, 'mount-a');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'unlock');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'unmount-a');
    await expectEffective(ctx, null);
  });

  it('lock() under a screen lock applies once the screen lock unmounts', async (ctx) => {
    await tap(ctx, 'mount-a');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'landscape-left');
    await expectEffective(ctx, 'landscape-right');
    await tap(ctx, 'unmount-a');
    await expectEffective(ctx, 'landscape-left');
  });
});
