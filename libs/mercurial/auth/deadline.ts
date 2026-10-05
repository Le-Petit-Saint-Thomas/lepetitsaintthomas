export const AUTH_DEADLINE_MS = 5_000;

export type AuthDeadline = {
  signal: AbortSignal;
  run<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T>;
};

const MAX_SDK_OPERATIONS = 8;
let sdkOperations = 0;

/**
 * SDK 0.5.0-beta cannot cancel its main fetch. Keep its slot until the actual
 * promise settles, including after a response timeout, to bound stalled
 * sockets/work per process. No queue: saturation fails closed immediately.
 */
export function runAuthTransport<T>(deadline: AuthDeadline, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  return deadline.run(async (signal) => {
    if (sdkOperations >= MAX_SDK_OPERATIONS) {
      throw Object.assign(new Error("Managed authentication capacity is unavailable."), { status: 503 });
    }
    sdkOperations++;
    try { return await work(signal); }
    finally { sdkOperations--; }
  });
}

function failure(name: "TimeoutError" | "AbortError") {
  return Object.assign(new Error(name === "TimeoutError" ? "Managed authentication exceeded its deadline." : "Managed authentication was cancelled."), {
    name, code: name === "TimeoutError" ? "ETIMEDOUT" : "ABORT_ERR", status: 503,
  });
}

/** One budget for the whole incoming request; no process-global transport changes. */
export async function withAuthDeadline<T>(request: Pick<Request, "signal"> | undefined, work: (deadline: AuthDeadline) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort(failure("AbortError"));
  const timer = setTimeout(() => controller.abort(failure("TimeoutError")), AUTH_DEADLINE_MS);
  request?.signal.addEventListener("abort", cancel, { once: true });
  if (request?.signal.aborted) cancel();
  const deadline: AuthDeadline = {
    signal: controller.signal,
    run: <Result>(operation: (signal: AbortSignal) => Promise<Result>) => new Promise<Result>((resolve, reject) => {
      const signal = controller.signal;
      const aborted = () => reject(signal.reason);
      if (signal.aborted) { aborted(); return; }
      signal.addEventListener("abort", aborted, { once: true });
      // Attach both handlers even when the deadline wins: a late SDK rejection
      // must not become an unhandled rejection or resume authorization work.
      Promise.resolve().then(() => {
        signal.throwIfAborted();
        return operation(signal);
      }).then((result) => {
        signal.removeEventListener("abort", aborted);
        if (signal.aborted) aborted(); else resolve(result);
      }, (error) => {
        signal.removeEventListener("abort", aborted);
        reject(signal.aborted ? signal.reason : error);
      });
    }),
  };
  try { return await work(deadline); }
  finally {
    clearTimeout(timer);
    request?.signal.removeEventListener("abort", cancel);
  }
}
