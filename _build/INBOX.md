# Sending a new video to the website

This is the handoff between Jason's video app and the CDF website. When a video is published on YouTube, the app drops one small package into this repo. A scheduled Claude run picks it up, updates the site, and opens a pull request for Jason to approve. Merging the pull request puts it live.

## Where

Commit a new folder to the `main` branch at:

```
_build/inbox/<any-unique-name>/
```

for example `_build/inbox/2026-12-24-little-victory/`. One folder per video. Do not edit anything else in the repo.

## What goes in it

### `session.json` (required)

```json
{
  "artist": "Little Victory",
  "youtube": "https://youtu.be/VIDEO_ID",
  "kind": "session",
  "title": "Steal Your Crown",
  "date": "2026-12-24",
  "headline": "Little Victory strip Steal Your Crown down to two",
  "summary": "Erica and Vince with just a guitar and a voice.",
  "note": "Live performance, CDF Studio",
  "slug": "little-victory",
  "hometown": "Chicago area, Illinois",
  "instagram": "https://www.instagram.com/handle"
}
```

| Field | Required | What it is |
| --- | --- | --- |
| `artist` | yes | Artist or band name as it should appear on the site |
| `youtube` | yes | YouTube link or the 11 character video ID |
| `kind` | yes | `session` for a performance, `interview` for a Jam w/ Jason interview |
| `title` | yes | Song title for a session; a short topic for an interview |
| `date` | yes | Publish date, `YYYY-MM-DD` |
| `headline` | no | News headline. Without it the site writes "<Song>, live from <Artist>" or "<Artist> sits down with Jason" |
| `summary` | no | One sentence for the News entry |
| `note` | no | Caption under the video. Default: "Live performance, CDF Studio" |
| `slug` | no | The artist page address, like `little-victory`. Worked out from the name if left out |
| `hometown`, `instagram` | no | Used when the artist is new to the site |

Copy rule for anything that shows on the site: no hyphens or dashes. The script also removes them.

### `photo.jpg` (optional)

A tall photo of the artist, ideally 9:16, any size. It is resized to 900 x 1600 WebP and saved in the repo root as `<slug>-<date>.webp`. Jason picks where it is used.

### `transcript.txt` (optional)

The interview or session transcript as plain text. Claude uses it to write or update the artist's page.

## What happens next

1. Every hour, a scheduled Claude run checks `_build/inbox/` on `main`.
2. It runs `python3 _build/ingest.py`, which adds the video to the artist's page and a News entry, then rebuilds every page.
3. If a transcript came, Claude rewrites the artist's write up from it. If the artist is new, Claude builds their page.
4. Claude opens a pull request. Vercel builds a preview link. Jason checks it and merges.

The same run also watches the CDF YouTube channel (@CDFmusicgroup), so a published video still reaches the site even if no package was sent. A package adds the photo, transcript and wording.
