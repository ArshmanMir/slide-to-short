import { lookupSlideshow, type ResolveResult } from "./tiktok-lookup";

const GAP_MS = 1500;
const MAX_TRIES = 6;
let lastRequest = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Looks a link up with spaced requests, waiting longer each time the service is busy. */
export async function queuedLookup(
  url: string,
  viaServer: () => Promise<ResolveResult>,
  onWaiting: () => void,
  wait: (ms: number) => Promise<unknown> = sleep,
): Promise<ResolveResult> {
  let result: ResolveResult;
  for (let attempt = 1; ; attempt++) {
    await wait(Math.max(0, lastRequest + GAP_MS - Date.now()));
    lastRequest = Date.now();
    result = await lookupSlideshow(url);
    if (!result.ok && result.unreachable) {
      await wait(GAP_MS);
      result = await viaServer();
      lastRequest = Date.now();
    }
    if (result.ok || !result.busy || attempt === MAX_TRIES) return result;
    onWaiting();
    await wait(attempt * 2000);
  }
}
