import { lookupSlideshow, type ResolveResult } from "./tiktok-lookup";

/** Server-side lookup, used when the visitor's browser cannot reach TikWM itself. */
export function resolveSlideshow(url: string): Promise<ResolveResult> {
  return lookupSlideshow(url, {
    "User-Agent": "Mozilla/5.0 (compatible; SlideshowConverter/1.0)",
    Accept: "application/json",
  });
}
