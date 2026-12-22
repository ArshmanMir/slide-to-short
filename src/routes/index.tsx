import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { MAX_LINKS, parseLinks } from "@/lib/links";
import { queuedLookup } from "@/lib/lookup-queue";
import { getSlideshow } from "@/lib/tiktok.functions";

const TITLE = "TikTok Slideshow Converter";
const DESCRIPTION =
  "Convert TikTok photo slideshows into 1080x1920 vertical videos with the original sound, ready for YouTube Shorts and Instagram Reels.";
const KEEP_MS = 5 * 60 * 1000;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Status = "waiting" | "downloading" | "converting" | "done" | "failed";

type Job = {
  id: number;
  url: string;
  status: Status;
  progress: number;
  detail?: string;
  error?: string;
  videoUrl?: string;
  fileName?: string;
  sizeMb?: string;
  expiresAt?: number;
  deleted?: boolean;
};

const FEATURES = [
  "9:16 vertical video (1080x1920)",
  "2.5 seconds per image",
  "Original audio",
  "Black bars for 3:4 photos",
  "Bulk processing",
];

const STATUS_LABEL: Record<Status, string> = {
  waiting: "Waiting",
  downloading: "Downloading",
  converting: "Converting",
  done: "Done",
  failed: "Failed",
};

const STATUS_CLASS: Record<Status, string> = {
  waiting: "bg-muted text-muted-foreground",
  downloading: "bg-brand/15 text-brand",
  converting: "bg-brand/15 text-brand",
  done: "bg-success/15 text-success",
  failed: "bg-destructive/15 text-destructive",
};

function Index() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const [now, setNow] = useState(0);
  const fetchSlideshow = useServerFn(getSlideshow);
  const nextId = useRef(1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    const pendingTimers = timers.current;
    const liveUrls = urls.current;
    return () => {
      clearInterval(interval);
      pendingTimers.forEach(clearTimeout);
      liveUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const update = (id: number, patch: Partial<Job>) =>
    setJobs((list) => list.map((job) => (job.id === id ? { ...job, ...patch } : job)));

  const runJob = async (job: Job) => {
    try {
      update(job.id, { status: "downloading", detail: "Finding photos and sound" });
      const result = await queuedLookup(
        job.url,
        () => fetchSlideshow({ data: { url: job.url } }),
        () => update(job.id, { detail: "Waiting in line, the lookup service is busy" }),
      );
      if (!result.ok) throw new Error(result.error);
      const { slideshow } = result;
      const { convertSlideshow } = await import("@/lib/converter");
      const blob = await convertSlideshow(
        { images: slideshow.images, audio: slideshow.audio },
        {
          onDownloaded: (done, total) =>
            update(job.id, {
              status: "downloading",
              detail: `${done} of ${total} files`,
              progress: total ? (done / total) * 100 : 0,
            }),
          onConverting: (fraction) =>
            update(job.id, {
              status: "converting",
              detail: `${slideshow.images.length} photos, ${slideshow.images.length * 2.5} s`,
              progress: fraction * 100,
            }),
        },
      );
      const videoUrl = URL.createObjectURL(blob);
      urls.current.push(videoUrl);
      const expiresAt = Date.now() + KEEP_MS;
      const { id: _id, error: _error, ...rest } = job;
      void _id;
      void _error;
      update(job.id, {
        ...rest,
        status: "done",
        progress: 100,
        detail: slideshow.audio
          ? "With original sound"
          : "This post has no sound; the video is silent",
        videoUrl,
        fileName: `tiktok-slideshow-${slideshow.id || job.id}.mp4`,
        sizeMb: (blob.size / 1024 / 1024).toFixed(1),
        expiresAt,
      });
      timers.current.push(
        setTimeout(() => {
          URL.revokeObjectURL(videoUrl);
          urls.current = urls.current.filter((u) => u !== videoUrl);
          setJobs((list) =>
            list.map((j) => {
              if (j.id !== job.id) return j;
              const { videoUrl: _gone, ...kept } = j;
              void _gone;
              return { ...kept, deleted: true };
            }),
          );
        }, KEEP_MS),
      );
    } catch (error) {
      update(job.id, {
        status: "failed",
        error: error instanceof Error ? error.message : "Something went wrong with this link.",
      });
    }
  };

  const handleConvert = async () => {
    const parsed = parseLinks(text);
    if (parsed.valid.length + parsed.invalid.length === 0) {
      setFormError("Paste at least one TikTok slideshow link.");
      return;
    }
    if (parsed.tooMany) {
      setFormError(`You can convert up to ${MAX_LINKS} links at a time.`);
      return;
    }
    if (parsed.invalid.length > 0) {
      setFormError(`Only TikTok links are accepted. Remove: ${parsed.invalid.join(", ")}`);
      return;
    }
    setFormError(null);
    const batch: Job[] = parsed.valid.map((url) => ({
      id: nextId.current++,
      url,
      status: "waiting",
      progress: 0,
    }));
    setJobs((list) => [...batch, ...list]);
    setText("");
    setRunning(true);
    // One link at a time: a failed link is recorded and the next one starts.
    for (const job of batch) {
      await runJob(job);
    }
    setRunning(false);
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto w-full max-w-xl px-4 py-10 sm:py-16">
        <header className="text-center">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">🎬 {TITLE}</h1>
          <p className="mt-3 text-base text-muted-foreground">
            Convert TikTok photo slideshows into vertical videos.
          </p>
        </header>

        <ul className="mt-8 grid gap-2 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <li key={feature} className="flex items-center gap-2">
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-brand" />
              <span className="min-w-0">{feature}</span>
            </li>
          ))}
        </ul>

        {!open ? (
          <Button size="lg" className="mt-6 w-full" onClick={() => setOpen(true)}>
            Get started
          </Button>
        ) : (
          <section className="mt-6 space-y-3">
            <label htmlFor="links" className="block text-sm font-medium">
              Paste TikTok slideshow links (one per line)
            </label>
            <Textarea
              id="links"
              rows={5}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="https://www.tiktok.com/@name/photo/…"
              className="resize-y bg-card font-mono text-sm"
              autoFocus
            />
            {formError && (
              <p role="alert" className="break-words text-sm text-destructive">
                {formError}
              </p>
            )}
            <Button size="lg" className="w-full" onClick={handleConvert} disabled={running}>
              {running ? "Converting…" : "Convert"}
            </Button>
          </section>
        )}

        <p className="mt-4 text-center text-xs text-muted-foreground">
          Videos are auto-deleted after 5 minutes.
        </p>

        {jobs.length > 0 && (
          <section aria-label="Results" className="mt-8 space-y-4">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} now={now} />
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

function JobCard({ job, now }: { job: Job; now: number }) {
  const secondsLeft = job.expiresAt ? Math.max(0, Math.ceil((job.expiresAt - now) / 1000)) : 0;
  const busy = job.status === "downloading" || job.status === "converting";
  return (
    <article className="rounded-xl border bg-card p-4" data-testid="job" data-status={job.status}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <p className="truncate font-mono text-xs text-muted-foreground">{job.url}</p>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_CLASS[job.status]}`}
        >
          {STATUS_LABEL[job.status]}
        </span>
      </div>

      {busy && (
        <div className="mt-3 space-y-1.5">
          <Progress value={job.progress} />
          <p className="text-xs text-muted-foreground">{job.detail}</p>
        </div>
      )}

      {job.status === "failed" && (
        <p className="mt-3 break-words text-sm text-destructive">{job.error}</p>
      )}

      {job.status === "done" && job.videoUrl && (
        <div className="mt-4 space-y-3">
          <video
            src={job.videoUrl}
            controls
            playsInline
            preload="metadata"
            className="mx-auto aspect-[9/16] max-h-[70vh] w-full max-w-[280px] rounded-lg bg-black"
          />
          <Button asChild className="w-full">
            <a href={job.videoUrl} download={job.fileName}>
              Download MP4 ({job.sizeMb} MB)
            </a>
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {job.detail}. Deleted in {Math.floor(secondsLeft / 60)}:
            {String(secondsLeft % 60).padStart(2, "0")}
          </p>
        </div>
      )}

      {job.status === "done" && job.deleted && (
        <p className="mt-3 text-sm text-muted-foreground">
          This video was deleted after 5 minutes. Convert the link again to get a new one.
        </p>
      )}
    </article>
  );
}
