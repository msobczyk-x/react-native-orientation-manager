import {
  expectInterface,
  expectLocked,
  expectRow,
  rotate,
  suite,
  tap,
} from './helpers';

suite('listeners', (it, platform) => {
  it('addLockListener and addInterfaceOrientationListener hear each change', async (ctx) => {
    await tap(ctx, 'add-listeners');
    await tap(ctx, 'landscape-right');
    await expectRow(ctx, 'listener-lock', 'Lock events: 1:landscape-right');
    await expectRow(
      ctx,
      'listener-interface',
      /^Interface events: [1-9]\d*:landscape-right$/
    );
    await tap(ctx, 'unlock');
    await expectRow(ctx, 'listener-lock', 'Lock events: 2:none');
    await expectRow(
      ctx,
      'listener-interface',
      /^Interface events: [1-9]\d*:portrait$/
    );
  });

  it('locking the mask already applied emits nothing', async (ctx) => {
    await tap(ctx, 'add-listeners');
    await tap(ctx, 'landscape-right');
    await expectRow(ctx, 'listener-lock', 'Lock events: 1:landscape-right');
    await tap(ctx, 'landscape-right');
    await tap(ctx, 'portrait');
    await expectRow(ctx, 'listener-lock', 'Lock events: 2:portrait');
  });

  it('locks made in one tick reach native once, as the last one', async (ctx) => {
    await tap(ctx, 'add-listeners');
    await tap(ctx, 'lock-burst');
    await expectLocked(ctx, 'portrait');
    await expectRow(ctx, 'listener-lock', 'Lock events: 1:portrait');
    await tap(ctx, 'read-getters');
    await expectRow(ctx, 'getters', /\|portrait$/);
    await expectRow(ctx, 'listener-interface', 'Interface events: 0:-');
  });

  it('remove() stops the listeners while the hooks keep updating', async (ctx) => {
    await tap(ctx, 'add-listeners');
    await tap(ctx, 'remove-listeners');
    await tap(ctx, 'landscape-left');
    await expectLocked(ctx, 'landscape-left');
    await expectInterface(ctx, { exact: 'landscape-left' });
    await expectRow(ctx, 'listener-lock', 'Lock events: 0:-');
    await expectRow(ctx, 'listener-interface', 'Interface events: 0:-');
  });

  if (platform === 'ios') {
    it('addDeviceOrientationListener hears rotations, even under a lock', async (ctx) => {
      await tap(ctx, 'portrait');
      await expectLocked(ctx, 'portrait');
      await tap(ctx, 'add-listeners');
      await rotate(ctx, 'landscape-left');
      await expectRow(
        ctx,
        'listener-device',
        /^Device events: [1-9]\d*:landscape-right$/
      );
      await rotate(ctx, 'portrait-upside-down');
      await expectRow(
        ctx,
        'listener-device',
        /^Device events: [1-9]\d*:portrait-upside-down$/
      );
      await expectInterface(ctx, { exact: 'portrait' });
    });
  }
});
