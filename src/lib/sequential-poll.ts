/**
 * Polls without ever stacking requests: the next run is scheduled only after the previous
 * one finished, so a slow server cannot pile up calls and delay page navigation.
 * `trigger()` runs one round now (ignored while a round is in flight).
 */
export function startSequentialPoll(run: () => Promise<void>, intervalMs: number) {
  let stopped = false;
  let running = false;
  let timer: number | undefined;

  const tick = async () => {
    if (stopped || running) return;
    running = true;
    try {
      await run();
    } catch {
      /* next round retries */
    } finally {
      running = false;
      if (!stopped) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void tick(), intervalMs);
      }
    }
  };

  void tick();

  return {
    trigger: () => void tick(),
    stop: () => {
      stopped = true;
      window.clearTimeout(timer);
    },
  };
}
