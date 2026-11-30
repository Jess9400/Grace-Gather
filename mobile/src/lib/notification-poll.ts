// One request at a time; slow/offline services must not build a request queue.
export function createNotificationPoll(
  load: (signal: AbortSignal) => Promise<boolean>,
  options: {
    now?: () => number;
    schedule?: typeof setTimeout;
    cancel?: typeof clearTimeout;
  } = {},
) {
  const now = options.now ?? Date.now;
  const schedule = options.schedule ?? setTimeout;
  const cancel = options.cancel ?? clearTimeout;
  let enabled = false;
  let stopped = false;
  let running = false;
  let failures = 0;
  let retryAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  const clear = () => {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
  };
  const request = () => {
    if (!enabled || stopped || running) return;
    clear();
    if (now() < retryAt) {
      timer = schedule(request, retryAt - now());
      return;
    }
    running = true;
    controller = new AbortController();
    const signal = controller.signal;
    const deadline = schedule(() => controller?.abort(), 12_000);
    void Promise.resolve()
      .then(() => load(signal))
      .then((ok) => {
        failures = ok ? 0 : failures + 1;
      }, () => { failures++; })
      .finally(() => {
        cancel(deadline);
        running = false;
        const delay = Math.min(120_000, 30_000 * 2 ** Math.min(failures, 2));
        retryAt = now() + (failures ? delay : 1_000);
        if (enabled && !stopped) timer = schedule(request, delay);
      });
  };
  return {
    refresh: request,
    setActive(active: boolean) {
      enabled = active;
      if (active) request();
      else {
        clear();
        controller?.abort();
      }
    },
    stop() {
      stopped = true;
      clear();
      controller?.abort();
    },
  };
}
