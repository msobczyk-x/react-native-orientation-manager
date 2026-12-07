import { useEffect, useRef, useSyncExternalStore } from 'react';
import Native, {
  type DeviceOrientation,
  type Orientation,
  type OrientationMask,
} from './NativeOrientationManager';
import { createLockController, type LockHandle } from './lockController';
import { createStore } from './store';

export type { DeviceOrientation, Orientation, OrientationMask };

export type Subscription = { remove(): void };

const lockController = createLockController(Native);

const interfaceOrientation = createStore(
  () => Native.getInterfaceOrientation(),
  Native.onInterfaceOrientationChange
);
const deviceOrientation = createStore(
  () => Native.getDeviceOrientation(),
  Native.onDeviceOrientationChange
);
const lockedMask = createStore<OrientationMask | null>(
  () => Native.getLockedMask(),
  (listener) => Native.onLockChange((event) => listener(event.mask))
);

/** Locks the app to `mask` until `unlock()` is called. Screen-scoped locks from `useOrientationLock` take precedence. */
export function lock(mask: OrientationMask): void {
  lockController.setBase(mask);
}

/** Clears the lock set by `lock()`. Screen-scoped locks from `useOrientationLock` stay active. */
export function unlock(): void {
  lockController.setBase(null);
}

export function getInterfaceOrientation(): Orientation {
  return Native.getInterfaceOrientation();
}

export function getDeviceOrientation(): DeviceOrientation {
  return Native.getDeviceOrientation();
}

/** The mask applied natively, or `null` when unlocked. Lags `lock()`/`unlock()` slightly; observe with `addLockListener` or `useLockedMask`. */
export function getLockedMask(): OrientationMask | null {
  return Native.getLockedMask();
}

/** Android: the system auto-rotate setting. iOS: always `true`. */
export function isAutoRotateEnabled(): boolean {
  return Native.isAutoRotateEnabled();
}

function toSubscription(unsubscribe: () => void): Subscription {
  return { remove: unsubscribe };
}

export function addInterfaceOrientationListener(
  listener: (orientation: Orientation) => void
): Subscription {
  return toSubscription(interfaceOrientation.subscribe(listener));
}

export function addDeviceOrientationListener(
  listener: (orientation: DeviceOrientation) => void
): Subscription {
  return toSubscription(deviceOrientation.subscribe(listener));
}

export function addLockListener(
  listener: (mask: OrientationMask | null) => void
): Subscription {
  return toSubscription(lockedMask.subscribe(listener));
}

export function useInterfaceOrientation(): Orientation {
  return useSyncExternalStore(
    interfaceOrientation.subscribe,
    interfaceOrientation.get
  );
}

export function useDeviceOrientation(): DeviceOrientation {
  return useSyncExternalStore(
    deviceOrientation.subscribe,
    deviceOrientation.get
  );
}

export function useLockedMask(): OrientationMask | null {
  return useSyncExternalStore(lockedMask.subscribe, lockedMask.get);
}

/**
 * Locks orientation while the calling component is mounted. The most recently
 * mounted lock wins; unmounting restores the previous one.
 */
export function useOrientationLock(mask: OrientationMask): void {
  const handle = useRef<LockHandle | null>(null);
  useEffect(() => {
    const own = lockController.push(mask);
    handle.current = own;
    return () => {
      own.release();
      handle.current = null;
    };
    // Mask changes go through `set` so the lock keeps its place in the stack.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    handle.current?.set(mask);
  }, [mask]);
}
