# Slide To Short

Build a working website called "TikTok Slideshow Converter" that turns TikTok photo slideshows into vertical videos for YouTube Shorts and Instagram Reels. It needs a real backend, not a mock-up.

PAGE
- Title: 🎬 TikTok Slideshow Converter
- Subtitle: Convert TikTok photo slideshows into vertical videos.
- A feature list: 9:16 (1080x1920), 2.5 seconds per image, original audio, black bars for 3:4 photos, bulk processing.
- A "Get started" button that opens a text box: "Paste TikTok slideshow links (one per line)".
- A "Convert" button.
- A note: "Videos are auto-deleted after 5 minutes."
- Dark, clean design that works well on phones.

BACKEND, for each link
1. Accept full and short TikTok links (including vm.tiktok.com and vt.tiktok.com).
2. Get all the slideshow photos in their original order, plus the post's original sound. Use a maintained library or API for this. Tell me which one, what it costs and any API key I need.
3. Use FFmpeg to make an MP4: H.264 video, AAC audio, 1080x1920, 30 fps, yuv420p.
4. Show each photo for exactly 2.5 seconds. Fit it inside the frame without cropping or stretching, with black filling the rest.
5. Start the sound from the beginning. Loop it if it's shorter than the video and cut it if it's longer.
6. Delete all files 5 minutes after the video is ready.

RESULTS
- Show the status of each link: waiting, downloading, converting, done or failed.
- Give each finished video a preview and a download button.
- If one link fails, show the reason and carry on with the others.
- Allow up to 10 links at a time and only accept TikTok addresses.

TESTING
First, make one real link work from start to finish, and show me the result before polishing the design. I will give you the test link. Never fake the data or use placeholder videos. If something can't be done on this platform or the free plan, tell me plainly.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/b872d57f-1bde-4909-962c-cc4842f3e37f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
