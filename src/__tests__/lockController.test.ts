import { expect, test } from '@jest/globals';
import type { OrientationMask } from '../NativeOrientationManager';
import { createLockController } from '../lockController';

function fakeNative(initial: OrientationMask | null = null) {
  const native = {
    current: initial,
    calls: [] as string[],
    lock(mask: OrientationMask) {
      native.current = mask;
      native.calls.push(`lock:${mask}`);
    },
    unlock() {
      native.current = null;
      native.calls.push('unlock');
    },
    getLockedMask: () => native.current,
  };
  return native;
}

const flush = () => Promise.resolve();

test('base lock and unlock reach native', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  controller.setBase('portrait');
  await flush();
  controller.setBase(null);
  await flush();
  expect(native.calls).toEqual(['lock:portrait', 'unlock']);
});

test('latest screen lock wins and releasing restores the previous one', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  controller.setBase('portrait');
  const outer = controller.push('landscape');
  const inner = controller.push('landscape-left');
  await flush();
  expect(native.current).toBe('landscape-left');

  inner.release();
  await flush();
  expect(native.current).toBe('landscape');
  outer.release();
  await flush();
  expect(native.current).toBe('portrait');
});

test('releasing a lock that is not on top keeps the top lock', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  const first = controller.push('portrait');
  await flush();
  controller.push('landscape');
  await flush();
  first.release();
  await flush();
  expect(native.current).toBe('landscape');
  expect(native.calls).toEqual(['lock:portrait', 'lock:landscape']);
});

test('changing a lower lock keeps the top lock in effect', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  const lower = controller.push('portrait');
  const upper = controller.push('landscape');
  lower.set('all');
  await flush();
  expect(native.current).toBe('landscape');

  upper.release();
  await flush();
  expect(native.current).toBe('all');
});

test('base changes do not override an active screen lock', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  const screen = controller.push('landscape');
  controller.setBase('portrait');
  controller.setBase(null);
  await flush();
  expect(native.current).toBe('landscape');
  screen.release();
  await flush();
  expect(native.current).toBe(null);
});

test('redundant changes are not sent to native', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  controller.setBase('portrait');
  await flush();
  const screen = controller.push('portrait');
  await flush();
  screen.release();
  screen.release();
  await flush();
  expect(native.calls).toEqual(['lock:portrait']);
});

test('a remount in the same tick sends one lock and no unlock', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  controller.push('landscape').release();
  controller.push('landscape');
  await flush();
  expect(native.calls).toEqual(['lock:landscape']);
});

test('swapping screen locks in the same tick sends only the new lock', async () => {
  const native = fakeNative();
  const controller = createLockController(native);
  const a = controller.push('landscape');
  await flush();
  a.release();
  controller.push('portrait');
  await flush();
  expect(native.calls).toEqual(['lock:landscape', 'lock:portrait']);
});

test('a lock surviving a JS reload is cleared by unlock', async () => {
  const native = fakeNative('landscape');
  const controller = createLockController(native);
  controller.setBase(null);
  await flush();
  expect(native.calls).toEqual(['unlock']);
});
