import { createFileRoute } from "@tanstack/react-router";

// Photos and sound live on TikTok's file servers, which browsers may not read directly.
// This route passes one file through, and only from the hosts below, so it is not an open proxy.
const ALLOWED_HOST =
  /(^|\.)(tiktokcdn(-[a-z]+)?\.com|tiktokv\.(com|us|eu)|tikwm\.com|muscdn\.com|ibyteimg\.com|byteoversea\.com)$/;

export const Route = createFileRoute("/api/media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const target = new URL(request.url).searchParams.get("u") ?? "";
        let url: URL;
        try {
          url = new URL(target);
        } catch {
          return new Response("Invalid address", { status: 400 });
        }
        if (url.protocol !== "https:" || !ALLOWED_HOST.test(url.hostname.toLowerCase())) {
          return new Response("Address not allowed", { status: 400 });
        }
        const upstream = await fetch(url.toString(), {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; SlideshowConverter/1.0)" },
        });
        if (!upstream.ok || !upstream.body) {
          return new Response(`TikTok file server answered ${upstream.status}`, { status: 502 });
        }
        const type = upstream.headers.get("content-type") ?? "application/octet-stream";
        if (!/^(image|audio|video)\//.test(type) && type !== "application/octet-stream") {
          return new Response("Unexpected file type", { status: 502 });
        }
        return new Response(upstream.body, {
          headers: { "Content-Type": type, "Cache-Control": "no-store" },
        });
      },
    },
  },
});
