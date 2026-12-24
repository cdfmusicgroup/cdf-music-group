"""Turns new session packages in _build/inbox/ into site updates, then rebuilds the site.

A package is a folder: _build/inbox/<anything>/session.json, plus an optional photo and transcript.
See _build/INBOX.md for the format. Run: python3 _build/ingest.py

For each package this script:
  - adds the video to the artist's page (data/videos.json) and its date (for Google video data)
  - adds a News entry (data/news.json)
  - resizes a photo, if one came, to a 900 x 1600 WebP in the repo root
  - moves the package to _build/inbox/done/ with a report.json
Then it runs build_all.py. It prints a summary, including anything a person (or Claude) still has to do:
  - needs_page: the artist has no page yet
  - needs_story: a transcript came, so the artist write up in stories.json can be updated
"""
import datetime, glob, html, json, os, re, shutil, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import BUILD, ROOT

INBOX = os.path.join(BUILD, 'inbox')
DONE = os.path.join(INBOX, 'done')
VIDEOS = os.path.join(BUILD, 'data', 'videos.json')
NEWS = os.path.join(BUILD, 'data', 'news.json')


def clean(t):
    """House style: no hyphens or dashes in visible copy."""
    t = (t or '').strip()
    t = re.sub(r'\s+[-\u2013\u2014]+\s+', ', ', t)
    t = re.sub(r'(?<=\w)[-\u2013\u2014](?=\w)', ' ', t)
    return re.sub(r'\s{2,}', ' ', t)


def slugify(name):
    s = name.lower().replace('\u0113', 'e').replace('&', 'and')
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s


def video_id(v):
    m = re.search(r'(?:v=|youtu\.be/|embed/|shorts/)([A-Za-z0-9_-]{11})', v or '')
    if m:
        return m.group(1)
    if re.fullmatch(r'[A-Za-z0-9_-]{11}', (v or '').strip()):
        return v.strip()
    return None


def has_page(slug):
    p = os.path.join(ROOT, f'{slug}.html')
    return os.path.exists(p) and 'class="art-head"' in open(p).read()


def resize_photo(src, dest):
    from PIL import Image, ImageOps, ImageCms
    import io
    im = ImageOps.exif_transpose(Image.open(src))
    icc = im.info.get('icc_profile')
    im = im.convert('RGB')
    if icc:
        try:
            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'))
        except Exception:
            pass
    w, h = im.size
    tw = min(w, round(h * 9 / 16))
    th = round(tw * 16 / 9)
    left, top = (w - tw) // 2, (h - th) // 2
    im = im.crop((left, top, left + tw, top + th)).resize((900, 1600), Image.LANCZOS)
    im.save(dest, 'WEBP', quality=78, method=6)


def main():
    pkgs = sorted(p for p in glob.glob(os.path.join(INBOX, '*', 'session.json')) if '/done/' not in p)
    if not pkgs:
        print(json.dumps({'processed': 0}))
        return
    videos = json.load(open(VIDEOS))
    news = json.load(open(NEWS))
    known = {v['id'] for items in videos.values() for v in items}
    for f in glob.glob(os.path.join(ROOT, '*.html')):
        known.update(re.findall(r'youtube(?:-nocookie)?\.com/embed/([A-Za-z0-9_-]{11})', open(f).read()))
    report = []
    for pj in pkgs:
        folder = os.path.dirname(pj)
        d = json.load(open(pj))
        artist = clean(d.get('artist'))
        vid = video_id(d.get('youtube') or d.get('youtube_id'))
        kind = 'interview' if (d.get('kind') or '').lower() == 'interview' else 'session'
        date = (d.get('date') or datetime.date.today().isoformat())[:10]
        title = clean(d.get('title'))
        slug = d.get('slug') or slugify(artist)
        r = {'package': os.path.basename(folder), 'artist': artist, 'slug': slug, 'video': vid, 'kind': kind, 'date': date, 'todo': []}
        if not artist or not vid or not title:
            r['error'] = 'session.json needs artist, youtube and title'
            report.append(r)
            continue
        if vid in known:
            r['note'] = 'video already on the site, skipped'
        else:
            videos.setdefault(slug, []).append({'id': vid, 'title': title, 'kind': kind, 'date': date,
                                                'note': clean(d.get('note')) or ('Interview on Jam w/ Jason' if kind == 'interview' else 'Live performance, CDF Studio')})
            known.add(vid)
            if has_page(slug):
                headline = clean(d.get('headline')) or (f'{artist} sits down with Jason' if kind == 'interview' else f'{title}, live from {artist}')
                news.append({'date': date, 'kind': 'cdf', 'tag': 'Interview' if kind == 'interview' else 'Session',
                             'title': headline, 'dek': clean(d.get('summary')), 'link': slug,
                             'linktext': 'Watch the interview' if kind == 'interview' else 'Watch the session', 'video': vid})
            else:
                r['todo'].append('needs_page')
        for ext in ('jpg', 'jpeg', 'png', 'heic', 'webp'):
            ph = os.path.join(folder, f'photo.{ext}')
            if os.path.exists(ph):
                dest = f'{slug}-{date.replace("-", "")}.webp'
                try:
                    resize_photo(ph, os.path.join(ROOT, dest))
                    r['photo'] = dest
                except Exception as e:
                    r['photo_error'] = str(e)[:200]
                break
        if os.path.exists(os.path.join(folder, 'transcript.txt')):
            r['todo'].append('needs_story')
        dest = os.path.join(DONE, f'{date}-{slug}')
        n = 2
        while os.path.exists(dest):
            dest = os.path.join(DONE, f'{date}-{slug}-{n}')
            n += 1
        os.makedirs(DONE, exist_ok=True)
        shutil.move(folder, dest)
        json.dump(r, open(os.path.join(dest, 'report.json'), 'w'), indent=1)
        r['moved_to'] = os.path.relpath(dest, ROOT)
        report.append(r)
    json.dump(videos, open(VIDEOS, 'w'), indent=1, ensure_ascii=False)
    json.dump(news, open(NEWS, 'w'), indent=1, ensure_ascii=False)
    b = subprocess.run([sys.executable, os.path.join(BUILD, 'build_all.py')], capture_output=True, text=True)
    print(json.dumps({'processed': len(report), 'packages': report, 'build': 'ok' if b.returncode == 0 else b.stdout + b.stderr}, indent=1))
    if b.returncode:
        sys.exit(1)


if __name__ == '__main__':
    main()
