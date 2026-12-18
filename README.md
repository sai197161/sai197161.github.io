# Portfolio site

Plain HTML/CSS/JS. No build step, no framework. **All content lives in `content.js`.**

## Updating the site

| I want to…            | Do this |
|-----------------------|---------|
| add a project         | copy a block in `projects` in `content.js`; put the image in `assets/projects/` and set `image: "assets/projects/foo.jpg"` (leave `""` for an auto-generated cover) |
| add/replace a resume  | drop the PDF in `resumes/`, add or edit a line in `resumes` (each one shows up in the dropdown) |
| write a post          | add a block to `posts` with markdown in `body` |
| hide the blog         | `showWriting: false` |
| change the hero video | `hero.video` (any URL; see "video + tracker" below) |
| change bio / contact  | `about`, `tagline`, `contact` |

Order of `projects` = order on the site. Each project's `skills.used` and `skills.learned` show
as chips on its page and feed the skill filter on the projects page.

## Run locally

```bash
python3 serve.py
```
then open http://localhost:8765. It works from any folder and turns off browser caching, so a
normal refresh always shows your latest edits. Don't open `index.html` by double-clicking: the
blob tracker and the PDF viewer need the site served over http.

## Deploy (GitHub Pages)

1. Make a repo (e.g. `sai197161.github.io`) and push these files.
2. Settings → Pages → deploy from branch `main`, folder `/`.
3. Every later update is: edit `content.js`, commit, push.

## Video + tracker

`js/tracker.js` does background subtraction → threshold → dilate → connected components →
greedy nearest-centroid tracking, drawn over the video. To read the video's pixels, the browser
needs the file to be same-origin (e.g. `assets/hero.mp4`) or served with CORS headers (Wikimedia
Commons does this). Livestreams (YouTube, EarthCam, GDOT 511 cams) don't allow it, so the video
would play but the tracker turns itself off.

Tuning: open devtools on the home page and try `__tracker.o.threshold = 30` (less noise),
`__tracker.o.minArea = 10`, `__tracker.o.alpha = 0.02` (slower background).

Default video path: `assets/hero.mp4` (mp4 / H.264 is the safest format; keep it short since it loops).
