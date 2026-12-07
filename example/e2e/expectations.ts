import type { DeviceOrientation as Rotation } from '@e2e-dev/mobile';
import type {
  Orientation,
  OrientationMask,
} from 'react-native-orientation-manager';

export type Platform = 'ios' | 'android';
export const PLATFORMS: Platform[] = ['ios', 'android'];

export type Cell = { exact: Orientation } | { within: Orientation[] };

export const MASKS: OrientationMask[] = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
  'all-but-upside-down',
  'all',
];

export const ROTATIONS: Rotation[] = [
  'portrait',
  'landscape-left',
  'landscape-right',
  'portrait-upside-down',
];

const ALLOWED: Record<OrientationMask, Orientation[]> = {
  'portrait': ['portrait'],
  'portrait-upside-down': ['portrait-upside-down'],
  'landscape': ['landscape-left', 'landscape-right'],
  'landscape-left': ['landscape-left'],
  'landscape-right': ['landscape-right'],
  'all-but-upside-down': ['portrait', 'landscape-left', 'landscape-right'],
  'all': [
    'portrait',
    'portrait-upside-down',
    'landscape-left',
    'landscape-right',
  ],
};

/** e2e names rotations after the device, the library after the interface, so landscapes swap. */
export function asInterface(rotation: Rotation): Orientation {
  if (rotation === 'landscape-left') return 'landscape-right';
  if (rotation === 'landscape-right') return 'landscape-left';
  return rotation;
}

/**
 * Platform facts the matrix depends on:
 * - iOS: Face ID iPhones never show upside-down; unlocked, the example's
 *   Info.plist allows portrait only; the simulator's rotation is reported as
 *   the device orientation.
 * - Android: unlocked, the activity follows the emulator's rotation; the
 *   multi-orientation masks are SENSOR modes that follow the accelerometer,
 *   which an emulator rotation doesn't move, and neither does the device row.
 */
export const PLATFORM = {
  ios: {
    shows: (o: Orientation) => o !== 'portrait-upside-down',
    followsRotation: () => true,
    deviceRowTracksRotation: true,
    unlocked: (_: Rotation): Orientation => 'portrait',
  },
  android: {
    shows: (_: Orientation) => true,
    followsRotation: (_: OrientationMask) => false,
    deviceRowTracksRotation: false,
    unlocked: asInterface,
  },
} satisfies Record<Platform, unknown>;

/** `previous` stays when the platform can't show anything `mask` allows. */
export function expectedInterface(
  platform: Platform,
  mask: OrientationMask,
  rotation: Rotation,
  previous: Orientation
): Cell {
  const facts = PLATFORM[platform];
  const showable = ALLOWED[mask].filter(facts.shows);
  if (showable.length === 0) return { exact: previous };
  if (showable.length === 1) return { exact: showable[0]! };
  const held = asInterface(rotation);
  if (facts.followsRotation(mask) && showable.includes(held)) {
    return { exact: held };
  }
  return { within: showable };
}
