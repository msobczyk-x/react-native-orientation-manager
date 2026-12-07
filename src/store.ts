import type { CodegenTypes } from 'react-native';

export type Store<T> = {
  get(): T;
  subscribe(listener: (value: T) => void): () => void;
};

/** Serves the last emitted value while subscribed so snapshots match events. */
export function createStore<T>(
  read: () => T,
  emitter: CodegenTypes.EventEmitter<T>
): Store<T> {
  const listeners = new Set<(value: T) => void>();
  let live: { value: T; subscription: { remove(): void } } | null = null;

  return {
    get() {
      return live ? live.value : read();
    },
    subscribe(listener) {
      listeners.add(listener);
      if (live === null) {
        const subscription = emitter((next) => {
          if (live) {
            live.value = next;
          }
          listeners.forEach((l) => l(next));
        });
        live = { value: read(), subscription };
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && live) {
          live.subscription.remove();
          live = null;
        }
      };
    },
  };
}
