export const MAX_LINKS = 10;

export type ParsedLinks = {
  valid: string[];
  invalid: string[];
  tooMany: boolean;
};

/** True only for http(s) addresses on tiktok.com or one of its subdomains (vm., vt., www., m.). */
export function isTikTokUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const host = url.hostname.toLowerCase();
  return host === "tiktok.com" || host.endsWith(".tiktok.com");
}

/** Splits pasted text into one link per line, keeping only TikTok addresses. */
export function parseLinks(text: string): ParsedLinks {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const candidate = /^https?:\/\//i.test(line) ? line : `https://${line}`;
    if (!isTikTokUrl(candidate)) {
      invalid.push(line);
    } else if (!valid.includes(candidate)) {
      valid.push(candidate);
    }
  }
  return { valid, invalid, tooMany: valid.length + invalid.length > MAX_LINKS };
}
