// Asks the TikWM API about a post. Used by the browser first (each visitor has their own
// address, so their own rate limit) and by the server as a fallback.
export type Slideshow = {
  id: string;
  title: string;
  author: string;
  images: string[];
  audio: string | null;
};

export type ResolveResult =
  | { ok: true; slideshow: Slideshow }
  | { ok: false; error: string; busy?: boolean; unreachable?: boolean };

const TIKWM_ENDPOINT = "https://www.tikwm.com/api/";

type TikwmResponse = {
  code?: number;
  msg?: string;
  data?: {
    id?: string;
    title?: string;
    images?: unknown;
    music?: string;
    music_info?: { play?: string };
    author?: { unique_id?: string };
  };
};

const BUSY: ResolveResult = {
  ok: false,
  busy: true,
  error: "The free TikTok lookup service is busy (1 request per second). Try this link again.",
};

export async function lookupSlideshow(
  url: string,
  headers?: Record<string, string>,
): Promise<ResolveResult> {
  let json: TikwmResponse;
  try {
    const response = await fetch(TIKWM_ENDPOINT, {
      method: "POST",
      ...(headers && { headers }),
      body: new URLSearchParams({ url, hd: "1" }),
    });
    if (response.status === 429) return BUSY;
    const text = await response.text();
    if (!response.ok) {
      console.error(`TikWM request failed [${response.status}]: ${text.slice(0, 300)}`);
      return {
        ok: false,
        unreachable: true,
        error: `The TikTok lookup service answered with an error (${response.status}). Try again in a minute.`,
      };
    }
    json = JSON.parse(text) as TikwmResponse;
  } catch (error) {
    console.error("TikWM request error", error);
    return {
      ok: false,
      unreachable: true,
      error: "The TikTok lookup service could not be reached. Try again in a minute.",
    };
  }

  if (json.code !== 0 || !json.data) {
    const msg = json.msg ?? "Unknown error";
    if (/limit/i.test(msg)) {
      console.error(`TikWM limit: ${msg}`);
      return BUSY;
    }
    if (/pars/i.test(msg)) {
      return {
        ok: false,
        error: "TikTok post not found. It may be private, deleted or the link is wrong.",
      };
    }
    return { ok: false, error: `TikTok lookup failed: ${msg}` };
  }

  const images = Array.isArray(json.data.images)
    ? json.data.images.filter((u): u is string => typeof u === "string" && u.startsWith("https://"))
    : [];
  if (images.length === 0) {
    return { ok: false, error: "This link is a regular video, not a photo slideshow." };
  }
  const audio = json.data.music_info?.play || json.data.music || null;
  return {
    ok: true,
    slideshow: {
      id: json.data.id ?? "",
      title: json.data.title ?? "",
      author: json.data.author?.unique_id ?? "",
      images,
      audio: audio && audio.startsWith("https://") ? audio : null,
    },
  };
}
