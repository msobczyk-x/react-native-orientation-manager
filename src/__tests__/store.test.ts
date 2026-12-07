import { expect, test } from '@jest/globals';
import { createStore } from '../store';

function fakeEmitter<T>() {
  const listeners = new Set<(value: T) => void>();
  const emitter = (listener: (value: T) => void) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  };
  return { emitter, emit: (v: T) => listeners.forEach((l) => l(v)), listeners };
}

test('reads native while nobody is subscribed', () => {
  let nativeValue = 'portrait';
  const { emitter } = fakeEmitter<string>();
  const store = createStore(() => nativeValue, emitter);
  expect(store.get()).toBe('portrait');
  nativeValue = 'landscape-left';
  expect(store.get()).toBe('landscape-left');
});

test('serves emitted values to subscribers and get()', () => {
  const { emitter, emit } = fakeEmitter<string>();
  const store = createStore(() => 'portrait', emitter);
  const seen: string[] = [];
  store.subscribe((v) => seen.push(v));
  emit('landscape-right');
  expect(seen).toEqual(['landscape-right']);
  expect(store.get()).toBe('landscape-right');
});

test('shares one native subscription and drops it after the last listener', () => {
  const { emitter, listeners } = fakeEmitter<string>();
  const store = createStore(() => 'portrait', emitter);
  const a = store.subscribe(() => {});
  const b = store.subscribe(() => {});
  expect(listeners.size).toBe(1);
  a();
  expect(listeners.size).toBe(1);
  b();
  expect(listeners.size).toBe(0);
});
