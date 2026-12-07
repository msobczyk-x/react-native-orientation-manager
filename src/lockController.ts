import type { OrientationMask } from './NativeOrientationManager';

export type NativeLock = {
  lock(mask: OrientationMask): void;
  unlock(): void;
  getLockedMask(): OrientationMask | null;
};

export type LockHandle = {
  set(mask: OrientationMask): void;
  release(): void;
};

export type LockController = {
  setBase(mask: OrientationMask | null): void;
  push(mask: OrientationMask): LockHandle;
};

/** Newest screen lock wins over the base lock; same-tick changes coalesce into one native call. */
export function createLockController(native: NativeLock): LockController {
  let base: OrientationMask | null = null;
  const stack: { mask: OrientationMask }[] = [];
  let applied: OrientationMask | null | undefined;
  let scheduled = false;

  function sync() {
    scheduled = false;
    const next = stack.at(-1)?.mask ?? base;
    if (applied === undefined) {
      applied = native.getLockedMask();
    }
    if (next === applied) {
      return;
    }
    applied = next;
    if (next === null) {
      native.unlock();
    } else {
      native.lock(next);
    }
  }

  function scheduleSync() {
    if (!scheduled) {
      scheduled = true;
      Promise.resolve().then(sync);
    }
  }

  return {
    setBase(mask) {
      base = mask;
      scheduleSync();
    },
    push(mask) {
      const entry = { mask };
      stack.push(entry);
      scheduleSync();
      return {
        set(next) {
          entry.mask = next;
          scheduleSync();
        },
        release() {
          const index = stack.indexOf(entry);
          if (index === -1) {
            return;
          }
          stack.splice(index, 1);
          scheduleSync();
        },
      };
    },
  };
}
