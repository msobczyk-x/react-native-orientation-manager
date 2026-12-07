import { adb, expectRow, suite, tap, type Ctx } from './helpers';

const setAutoRotate = (ctx: Ctx, on: boolean) =>
  adb(
    ctx,
    'settings',
    'put',
    'system',
    'accelerometer_rotation',
    on ? '1' : '0'
  );

suite('isAutoRotateEnabled', (it, platform) => {
  if (platform !== 'android') return;

  it('reads the system auto-rotate setting', async (ctx) => {
    const before = adb(
      ctx,
      'settings',
      'get',
      'system',
      'accelerometer_rotation'
    );
    try {
      setAutoRotate(ctx, true);
      await tap(ctx, 'refresh-auto-rotate');
      await expectRow(ctx, 'auto-rotate', 'Auto-rotate: true');
      setAutoRotate(ctx, false);
      await tap(ctx, 'refresh-auto-rotate');
      await expectRow(ctx, 'auto-rotate', 'Auto-rotate: false');
    } finally {
      setAutoRotate(ctx, before === '1');
    }
  });
});
