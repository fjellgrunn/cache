/// <reference types="node" />
import { setInterval as nodeSetInterval } from 'node:timers';
import { afterEach, expect, it, vi } from 'vitest';
import { unrefTimer } from '../../src/utils/unrefTimer';

const importOperations = async () => {
  await import('../../src/ops/all');
  return import('../../src/ops/get');
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('registers both housekeeping callbacks when the browser returns numeric handles', async () => {
  const setInterval = vi.fn<(callback: () => void, delay: number) => number>()
    .mockReturnValueOnce(101)
    .mockReturnValueOnce(102);
  const clearInterval = vi.fn();
  vi.stubGlobal('setInterval', setInterval);
  vi.stubGlobal('clearInterval', clearInterval);

  const { cleanup } = await importOperations();

  expect(setInterval.mock.calls).toEqual([
    [expect.any(Function), 30_000],
    [expect.any(Function), 60_000],
  ]);
  expect(clearInterval).not.toHaveBeenCalled();
  for (const [callback] of setInterval.mock.calls) {
    expect(callback).not.toThrow();
  }
  cleanup();
  expect(clearInterval).toHaveBeenCalledExactlyOnceWith(102);
});

it('unreferences both Node housekeeping handles without cancelling them', async () => {
  const handles: ReturnType<typeof nodeSetInterval>[] = [];
  vi.stubGlobal('setInterval', (callback: () => void, delay: number) => {
    const handle = nodeSetInterval(callback, delay);
    handles.push(handle);
    return handle;
  });
  const clearInterval = vi.spyOn(globalThis, 'clearInterval');
  try {
    await importOperations();
    expect(handles.map(handle => handle.hasRef())).toEqual([false, false]);
    expect(clearInterval).not.toHaveBeenCalled();
  } finally {
    clearInterval.mockRestore();
    for (const handle of handles) globalThis.clearInterval(handle);
  }
});

it.each([null, {}, { unref: true }])('ignores a timer without a callable unref: %j', (timer) => {
  expect(() => unrefTimer(timer)).not.toThrow();
});
