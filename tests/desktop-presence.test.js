import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import presence from '../app/desktop-presence.cjs';

it('reports system state changes while watching and stops sampling on disable', () => {
  vi.useFakeTimers();
  let state = 'active';
  const monitor = Object.assign(new EventEmitter(), { getSystemIdleState: () => state });
  const changes = [];
  const stop = presence.watchDesktopPresence(monitor, (next) => changes.push(next));
  try {
    vi.advanceTimersByTime(10_000);
    state = 'idle';
    vi.advanceTimersByTime(10_000);
    state = 'active';
    vi.advanceTimersByTime(10_000);
    monitor.emit('lock-screen');
    vi.advanceTimersByTime(10_000);
    monitor.emit('unlock-screen');
    expect(changes).toEqual(['active', 'idle', 'active', 'locked', 'active']);
    stop();
    monitor.emit('suspend');
    state = 'idle';
    vi.advanceTimersByTime(10_000);
    expect(changes.at(-1)).toBe('active');
  } finally {
    stop();
    vi.useRealTimers();
  }
});
