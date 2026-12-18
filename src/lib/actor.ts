import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Which shared counter device (if any) the current till request came from.
 * Set once in the staff actions; every event, blocked-scan log and treat written during
 * that request records the device, without threading it through every function.
 */
const store = new AsyncLocalStorage<{ deviceId: string | null }>();

export function withDevice<T>(deviceId: string | null, fn: () => Promise<T>): Promise<T> {
  return store.run({ deviceId }, fn);
}

export function currentDeviceId(): string | null {
  return store.getStore()?.deviceId ?? null;
}
