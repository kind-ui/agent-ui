function clock(interval: number) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  return (listener: () => void): (() => void) => {
    listeners.add(listener);
    timer ??= setInterval(() => {
      for (const each of listeners) each();
    }, interval);
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      clearInterval(timer);
      timer = undefined;
    };
  };
}

/**
 * Calls `listener` once a minute, on one page-wide timer, so a page left open past midnight can read `todayKey` again
 * and move "Today" to "Yesterday". Returns the unsubscribe; the timer stops with the last listener.
 */
export const everyMinute = clock(60_000);
export const everySecond = clock(1_000);
