import { MASKS, PLATFORM, ROTATIONS, expectedInterface } from './expectations';
import {
  expectInterface,
  expectLocked,
  readInterface,
  rotate,
  suite,
  tap,
  unlockedNow,
} from './helpers';

suite('lock(mask) with the device held each way', (it, platform) => {
  for (const rotation of ROTATIONS) {
    for (const mask of MASKS) {
      it(`${mask} held ${rotation}`, async (ctx) => {
        await rotate(ctx, rotation);
        const unlocked = PLATFORM[platform].unlocked(rotation);
        await expectInterface(ctx, { exact: unlocked });

        await tap(ctx, mask);

        await expectLocked(ctx, mask);
        await expectInterface(
          ctx,
          expectedInterface(platform, mask, rotation, unlocked)
        );
      });
    }
  }
});

suite('lock(a) then lock(b)', (it, platform) => {
  for (const from of MASKS) {
    for (const to of MASKS.filter((m) => m !== from)) {
      it(`${from} -> ${to}`, async (ctx) => {
        await tap(ctx, from);
        await expectLocked(ctx, from);
        await expectInterface(
          ctx,
          expectedInterface(platform, from, 'portrait', 'portrait')
        );
        const previous = await readInterface(ctx);

        await tap(ctx, to);

        await expectLocked(ctx, to);
        await expectInterface(
          ctx,
          expectedInterface(platform, to, 'portrait', previous)
        );
      });
    }
  }
});

suite('rotating while locked', (it, platform) => {
  for (const mask of MASKS) {
    it(mask, async (ctx) => {
      await tap(ctx, mask);
      await expectLocked(ctx, mask);

      for (const rotation of [...ROTATIONS.slice(1), 'portrait' as const]) {
        const previous = await readInterface(ctx);
        await rotate(ctx, rotation);
        await expectLocked(ctx, mask);
        await expectInterface(
          ctx,
          expectedInterface(platform, mask, rotation, previous)
        );
      }
    });
  }
});

suite('unlock()', (it, platform) => {
  for (const rotation of ROTATIONS) {
    for (const mask of MASKS) {
      it(`from ${mask} held ${rotation}`, async (ctx) => {
        await rotate(ctx, rotation);
        const unlocked = PLATFORM[platform].unlocked(rotation);
        await tap(ctx, mask);
        await expectLocked(ctx, mask);
        await expectInterface(
          ctx,
          expectedInterface(platform, mask, rotation, unlocked)
        );

        await tap(ctx, 'unlock');

        await expectLocked(ctx, null);
        await expectInterface(ctx, { exact: unlockedNow(ctx, rotation) });
      });
    }
  }
});
