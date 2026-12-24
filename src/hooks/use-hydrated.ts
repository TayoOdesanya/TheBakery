'use client';
import { useSyncExternalStore } from 'react';
const subscribe = () => () => {};
// Keep important buttons disabled until React has attached their event handlers.
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
