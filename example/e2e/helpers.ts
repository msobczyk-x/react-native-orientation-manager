import { execFileSync } from 'node:child_process';
import {
  beforeAll,
  beforeEach,
  describe,
  test,
  type Device,
  type DeviceOrientation as Rotation,
} from '@e2e-dev/mobile';
import { expect } from 'e2e';
import type { TestFixtures } from 'e2e';
import type {
  Orientation,
  OrientationMask,
} from 'react-native-orientation-manager';
import {
  PLATFORM,
  PLATFORMS,
  asInterface,
  type Cell,
  type Platform,
} from './expectations';

type Screen = TestFixtures['screen'];
export type Ctx = { screen: Screen; device: Device; platform: Platform };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const row = (ctx: Ctx, id: string) => ctx.screen.getByTestId(id);

/** Retries until the `taps` row moves: both OSes drop taps mid-rotation. Buttons are idempotent. */
export async function tap(ctx: Ctx, title: string) {
  const taps = row(ctx, 'taps');
  const read = () => taps.textContent().catch(() => 'reloading');
  for (let attempt = 1; attempt <= 3; attempt++) {
    const before = await read();
    try {
      await ctx.screen.getByTestId(`btn-${title}`).tap();
    } catch (error) {
      if (!String(error).includes('Touch injection was refused')) throw error;
    }
    for (let waited = 0; waited < 2000; waited += 200) {
      if ((await read()) !== before) return;
      await sleep(200);
    }
  }
  throw new Error(`tap on btn-${title} never registered after 3 attempts`);
}

export async function expectRow(ctx: Ctx, id: string, text: string | RegExp) {
  await expect(row(ctx, id)).toHaveText(text);
}

export async function expectLocked(ctx: Ctx, mask: OrientationMask | null) {
  await expectRow(ctx, 'locked', `Locked: ${mask ?? 'none'}`);
}

export async function expectInterface(ctx: Ctx, cell: Cell) {
  await expectRow(
    ctx,
    'interface',
    'exact' in cell
      ? `Interface: ${cell.exact}`
      : new RegExp(`^Interface: (${cell.within.map(escape).join('|')})$`)
  );
}

export async function readInterface(ctx: Ctx): Promise<Orientation> {
  const text = await row(ctx, 'interface').textContent();
  return text!.replace('Interface: ', '') as Orientation;
}

export function adb(ctx: Ctx, ...args: string[]): string {
  const serial = ctx.device.unstable_raw.deviceId;
  return execFileSync('adb', ['-s', serial, 'shell', ...args], {
    encoding: 'utf8',
  }).trim();
}

/** Android display rotation, in quarter turns, that shows each orientation unlocked. */
const QUARTER_TURNS: Record<Orientation, number> = {
  'portrait': 0,
  'landscape-right': 1,
  'portrait-upside-down': 2,
  'landscape-left': 3,
};

const displayRotation = (ctx: Ctx) =>
  adb(ctx, 'dumpsys', 'window', 'displays').match(
    /mCurrentRotation=ROTATION_(\d+)/
  )?.[1];

/** Android sets rotation directly: `device.setOrientation` waits for a turn a lock forbids. */
export async function rotate(ctx: Ctx, rotation: Rotation) {
  if (ctx.platform === 'android') {
    const turns = QUARTER_TURNS[asInterface(rotation)];
    adb(ctx, 'settings', 'put', 'system', 'accelerometer_rotation', '0');
    adb(ctx, 'settings', 'put', 'system', 'user_rotation', String(turns));
    const degrees = String(turns * 90);
    for (let waited = 0; waited < 1500; waited += 250) {
      if (displayRotation(ctx) === degrees) break;
      await sleep(250);
    }
    await sleep(800);
  } else {
    await ctx.device.setOrientation(rotation);
  }
  if (PLATFORM[ctx.platform].deviceRowTracksRotation) {
    await expectRow(ctx, 'device', `Device: ${asInterface(rotation)}`);
  }
}

/** Android reads rotation back: it moves to a locked app's rotation while auto-rotate is off. */
export function unlockedNow(ctx: Ctx, rotation: Rotation): Orientation {
  if (ctx.platform !== 'android')
    return PLATFORM[ctx.platform].unlocked(rotation);
  const turns = Number(adb(ctx, 'settings', 'get', 'system', 'user_rotation'));
  const shown = (Object.keys(QUARTER_TURNS) as Orientation[]).find(
    (o) => QUARTER_TURNS[o] === turns
  );
  return shown!;
}

export async function reset(ctx: Ctx) {
  await tap(ctx, 'reset');
  await expectLocked(ctx, null);
  await rotate(ctx, 'portrait');
  await expectInterface(ctx, {
    exact: PLATFORM[ctx.platform].unlocked('portrait'),
  });
  await expectRow(ctx, 'listener-lock', 'Lock events: 0:-');
}

type Case = (title: string, body: (ctx: Ctx) => Promise<void>) => void;

export function suite(
  name: string,
  body: (it: Case, platform: Platform) => void
) {
  for (const platform of PLATFORMS) {
    describe(`${name} [${platform}]`, { platforms: [platform] }, () => {
      beforeAll(async ({ app }) => {
        await app.open();
      });
      beforeEach(async ({ screen, device }) => {
        await reset({ screen, device, platform });
      });
      body(
        (title, run) =>
          test(title, async ({ screen, device }) => {
            await run({ screen, device, platform });
          }),
        platform
      );
    });
  }
}
