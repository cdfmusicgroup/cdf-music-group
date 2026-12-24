import re, sys, glob, html, os
from bs4 import BeautifulSoup, NavigableString
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from paths import BUILD, ROOT, SRC
import chrome, json
from dates import YT_DATES

OUT = ROOT

AMBER = {'#C49A3C': '#C96C1A', '#c49a3c': '#C96C1A'}


def dehyphen(t):
    return re.sub(r'(?<=[A-Za-z])-(?=[A-Za-z])', ' ', t)


def clean_text(el):
    """Inner HTML of an element with hyphens removed from text nodes only; keeps strong/em/a/br."""
    if el is None:
        return ''
    el = BeautifulSoup(str(el), 'html.parser')
    for node in el.find_all(string=True):
        if isinstance(node, NavigableString) and node.parent.name not in ('script', 'style'):
            node.replace_with(undash(dehyphen(str(node))))
    root = el.find()
    return ''.join(str(c) for c in root.contents).strip() if root else ''


def txt(el):
    return undash(dehyphen(' '.join(el.get_text(' ', strip=True).split()))) if el else ''


def undash(t):
    return re.sub(r'\s+[—–]\s+', ', ', t)


def nomid(t):
    return re.sub(r'\s*[·•]\s*', ', ', t).strip(', ')


def sentence(t):
    t = re.sub(r'\s+', ' ', t.replace('+', 'and')).strip()
    words = t.split(' ')
    low = {'live', 'session', 'sessions', 'interview', 'performance', 'performances', 'remote', 'studio', 'and', 'on', 'location', 'acoustic', 'full', 'band'}
    out = [w if i == 0 or w.lower() not in low else w.lower() for i, w in enumerate(words)]
    r = ' '.join(out)
    return r[:1].upper() + r[1:]


def iframe_html(f, eager=False, facade=False):
    src = f['src'] if isinstance(f, dict) else f['src']
    title = html.escape(f.get('title', ''), quote=True)
    if 'spotify' in src:
        h = f.get('height', '232')
        return (f'<iframe src="{src}" title="{title}" width="100%" height="{h}" style="border:0;border-radius:0" '
                f'allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>')
    frame = (f'<iframe src="{src}" title="{title}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; '
             f'gyroscope; picture-in-picture" allowfullscreen{"" if eager else " loading=\"lazy\""}></iframe>')
    m = re.search(r'youtube(?:-nocookie)?\.com/embed/([A-Za-z0-9_-]{11})', src)
    if not facade or not m:
        return frame
    vid = m.group(1)
    label = html.escape(re.sub(r',? ?live at CDF Music Group$', '', html.unescape(title)) or 'video', quote=True)
    fb = ' onload="if(this.naturalWidth&lt;=120)this.src=this.src.replace(\'maxresdefault\',\'hqdefault\')" onerror="if(this.src.indexOf(\'maxres\')>-1){this.src=this.src.replace(\'maxresdefault\',\'hqdefault\')}else{this.style.visibility=\'hidden\'}"'
    return (f'<div class="yt" data-src="{src}" data-title="{title}"><img src="https://i.ytimg.com/vi/{vid}/maxresdefault.jpg" alt="" loading="lazy"{fb}>'
            f'<button type="button" class="yt-play" aria-label="Play {label}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button></div>'
            f'<noscript>{frame}</noscript>')


CSS = r'''
.art-head{padding:36px 0 28px;border-bottom:1px solid var(--ink)}
.crumb{font-size:15px;font-weight:600;color:var(--ink-2)}
.art-bar{display:block;width:46px;height:5px;background:var(--accent);margin:22px 0 18px}
.art-head .hd{font-size:clamp(56px,9vw,120px);line-height:.86}
.stand{font-family:var(--font-display);font-weight:700;text-transform:uppercase;font-size:clamp(22px,2.6vw,30px);line-height:1.05;margin:14px 0 0;color:var(--ink-2)}
.meta-row{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:18px;font-size:15px;color:var(--ink-2)}
.meta-row strong{color:var(--ink);font-weight:600}
.lead-video{padding:32px 0 0}
.cap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:12px;font-size:15px;color:var(--ink-2)}
.cap strong{color:var(--ink);font-weight:600}
.story-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:32px;padding:40px 0 48px;border-bottom:1px solid var(--rule)}
.story{grid-column:1 / span 7;min-width:0}
.story .hd{font-size:clamp(34px,4vw,48px);margin-bottom:18px}
.story p{margin:0 0 16px;font-size:18px;line-height:1.65;max-width:680px}
.story strong{font-weight:600}
.duo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);margin-top:28px;border-top:1px solid var(--ink);padding-top:18px}
.duo h3{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:24px;line-height:1;margin:0}
.duo .role{font-size:14px;font-weight:600;color:var(--ink-2);margin-top:6px}
.duo p{font-size:16px;margin:8px 0 0}
.rail{grid-column:9 / span 4;min-width:0}
.glance{border-top:3px solid var(--accent)}
.glance h2{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:24px;line-height:1;margin:16px 0 4px}
.fact{padding:14px 0;border-bottom:1px solid var(--rule)}
.fact h3{font-size:17px;font-weight:600;margin:0;line-height:1.3}
.fact p{font-size:15px;color:var(--ink-2);margin:4px 0 0;line-height:1.5}
.follow{margin-top:28px;background:var(--paper-2);padding:18px 20px 20px}
.follow h2{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:22px;line-height:1;margin:0}
.follow .handle{font-size:14px;color:var(--ink-2);margin-top:4px}
.follow ul{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.follow a{display:inline-block;border:1px solid var(--ink);padding:7px 12px;font-size:15px;font-weight:600;transition:background-color .2s ease,color .2s ease}
.follow a:hover{background:var(--ink);color:var(--paper)}
.vgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap)}
.interview{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:24px}
.interview .copy{grid-column:1 / span 4;min-width:0}
.interview .copy p{margin:0;font-size:17px;color:var(--ink-2)}
.interview .vid{grid-column:5 / span 8;min-width:0}
.listen-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap);align-items:start}
.listen-row .k{font-size:15px;font-weight:600;margin-bottom:10px}
.more-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap)}
.more-grid a{display:block;min-width:0}
.more-grid .pic{aspect-ratio:4 / 5;overflow:hidden;background:var(--studio)}
.more-grid img{width:100%;height:100%;object-fit:cover;object-position:center top;color:transparent}
.more-grid .hd{font-size:24px;margin-top:12px}
.more-grid .dek{font-size:15px;margin-top:4px}
@media (max-width:900px){
  .art-head{padding-top:22px}
  .story,.rail,.interview .copy,.interview .vid{grid-column:1 / -1}
  .vgrid,.listen-row,.duo{grid-template-columns:minmax(0,1fr)}
  .more-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 16px}
  .more-grid a:nth-child(3){display:none}
  .story p{font-size:17px}
}
'''


import os as _os
STORIES = json.load(open(BUILD + '/stories.json')) if _os.path.exists(BUILD + '/stories.json') else {}


VIDEO_FIX = {
    'eli-parker': {'perfs': [('Mh9xpD6yEc0', 'Violet Night', 'Live performance, CDF Studio'),
                             ('PWwlIgFpbyM', 'Microscope', 'Live performance, CDF Studio')], 'iv': 'bEQfqjeZuXg'},
    'marques-morel': {'iv': 'NmMk4TBJpmw'},
    'river-glen': {'add': [('iZFzbS6O6WM', 'Autumn Leaves', 'Stripped down live, CDF Studio'),
                           ('_QXIQofz36g', 'Neighbors to Nature', 'Live performance, CDF Studio')]},
    'sophie-coyote': {'add': [('wewNH5p2exw', 'Lullaby', 'Warehouse session')]},
    'rachel-neal': {'add': [('26iAyu3el_k', 'Seventeen', 'Unreleased, live at CDF Studio')]},
}

# Videos added through the inbox: sessions join "More from the session", an interview fills "The interview"
_vf = os.path.join(BUILD, 'data', 'videos.json')
if os.path.exists(_vf):
    for _slug, _items in json.load(open(_vf)).items():
        _fix = VIDEO_FIX.setdefault(_slug, {})
        for _v in sorted(_items, key=lambda v: v.get('date', '')):
            if _v.get('kind') == 'interview':
                _fix.setdefault('iv', _v['id'])
            else:
                _have = {x[0] for x in _fix.get('add', []) + _fix.get('perfs', [])}
                if _v['id'] not in _have:
                    _fix.setdefault('add', []).append((_v['id'], _v['title'], _v.get('note') or 'Live performance, CDF Studio'))


def build(slug):
    raw = open(f'{SRC}/{slug}.html').read()
    s = BeautifulSoup(raw, 'html.parser')
    meta = chrome.meta_from(s)
    # dehyphen description metas (visible in search results)
    meta = re.sub(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")([^"]*)',
                  lambda m: m.group(1) + dehyphen(m.group(2)), meta)
    meta = re.sub(r'<title>([^<]*)</title>', lambda m: '<title>' + m.group(1) + '</title>', meta)
    def fill(m):
        d = json.loads(m.group(1))
        def walk(o):
            if isinstance(o, dict):
                if str(o.get('uploadDate', '')).startswith('REPLACE'):
                    vid = re.search(r'(?:embed/|v=|vi/)([A-Za-z0-9_-]{11})', json.dumps(o))
                    if vid and vid.group(1) in YT_DATES:
                        o['uploadDate'] = YT_DATES[vid.group(1)]
                for v in o.values(): walk(v)
            elif isinstance(o, list):
                for v in o: walk(v)
        walk(d)
        return '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False, indent=2) + '</script>'
    meta = re.sub(r'<script type="application/ld\+json">(.*?)</script>', fill, meta, flags=re.S)
    acc = re.search(r'--accent:\s*(#[0-9A-Fa-f]{6})', raw)
    accent = AMBER.get(acc.group(1), acc.group(1)) if acc else '#2D8FFF'

    hero = s.select_one('section.hero')
    eyebrow = txt(hero.select_one('.hero-eyebrow'))
    typ = sentence(re.sub(r'^CDF Music Group\s*[·•]?\s*', '', eyebrow, flags=re.I))
    name = txt(hero.select_one('.hero-name'))
    tagline = nomid(txt(hero.select_one('.hero-genre')))
    tags = [txt(t) for t in hero.select('.hero-tag')]

    bio = s.select_one('section.bio')
    bio_h = bio.find('h2')
    bio_head = dehyphen(' '.join(bio_h.get_text(' ', strip=True).split())) if bio_h else f'About {name}'
    paras = [clean_text(p) for p in bio.select('p')]
    _st = STORIES.get(slug)
    if _st:
        bio_head = _st.get('head', bio_head)
        def _sq(x):
            x = re.sub(r'(^|[\s(])"', '\\1\u201c', x).replace('"', '\u201d')
            return x.replace("'", '\u2019')
        paras = [html.escape(_sq(x), quote=False) for x in _st['paras']]
    facts = [(txt(f.select_one('.bio-fact-title')), nomid(txt(f.select_one('.bio-fact-desc')))) for f in bio.select('.bio-fact')]

    duo = [(txt(m.select_one('.duo-name')), nomid(txt(m.select_one('.duo-role'))), txt(m.select_one('.duo-desc')))
           for m in s.select('.duo-strip .duo-member')]

    perfs = []
    for c in s.select('section.performances .video-card'):
        f = c.find('iframe')
        if f:
            perfs.append((f, re.sub(r'(?:,|\s*[—–])\s*CDF Music Group$', '', txt(c.select_one('.video-title'))), nomid(txt(c.select_one('.video-meta')))))
    iv = s.select_one('section.interview')
    iv_recap = ''.join(f'<p>{clean_text(p)}</p>' for p in iv.select('p')) if iv else ''
    iv_frames = iv.select('iframe') if iv else []
    _vf = VIDEO_FIX.get(slug, {})
    _mk = lambda vid, t: {'src': f'https://www.youtube.com/embed/{vid}', 'title': t}
    if 'perfs' in _vf:
        perfs = [(_mk(v, f'{t}, live at CDF Music Group'), t, m) for v, t, m in _vf['perfs']]
    for v, t, m in _vf.get('add', []):
        perfs.append((_mk(v, f'{t}, live at CDF Music Group'), t, m))
    if 'iv' in _vf:
        iv_frames = [_mk(_vf['iv'], 'Interview on Jam w/ Jason, CDF Music Group')]

    spot = []
    for sec in s.select('section.spotify-section'):
        f = sec.find('iframe')
        if f:
            kind = 'episode' if '/episode/' in f['src'] or '/show/' in f['src'] else 'artist'
            spot.append((kind, f))

    follow = None
    for d in s.select('main > div'):
        links = d.find_all('a')
        if links and 'Follow' in d.get_text():
            divs = [x for x in d.find_all('div') if not x.find('div') and not x.find('a')]
            label = txt(divs[0]) if divs else f'Follow {name}'
            handle = txt(divs[1]) if len(divs) > 1 else ''
            follow = (label, handle, [(a['href'], txt(a)) for a in links])

    more = []
    for a in s.select('.more-card'):
        bg = a.select_one('.more-bg')
        m = re.search(r"url\('([^']+)'\)", bg.get('style', '')) if bg else None
        more.append((a['href'], txt(a.select_one('.more-artist')), nomid(txt(a.select_one('.more-genre'))), m.group(1) if m else ''))

    # ---- compose
    out = []
    out.append(f'''<article class="art">
<div class="wrap">
  <header class="art-head">
    <a href="/sessions" class="crumb lk">Sessions</a>
    <span class="art-bar" aria-hidden="true"></span>
    <h1 class="hd">{html.escape(name)}</h1>
    {f'<p class="stand">{html.escape(tagline)}</p>' if tagline else ''}
    <div class="meta-row"><strong>{html.escape(typ)}</strong>{''.join(f'<span>{html.escape(t)}</span>' for t in tags)}</div>
  </header>
''')
    lead = None
    if perfs:
        lead = perfs.pop(0)
        out.append(f'''  <div class="lead-video">
    <div class="embed">{iframe_html(lead[0], eager=True)}</div>
    <div class="cap"><strong>{html.escape(lead[1])}</strong><span>{html.escape(lead[2])}</span></div>
  </div>
''')
    elif iv_frames:
        f = iv_frames.pop(0)
        lead = (f, 'The interview', 'Jam w/ Jason')
        out.append(f'''  <div class="lead-video">
    <div class="embed">{iframe_html(f, eager=True)}</div>
    <div class="cap"><strong>The interview</strong><span>Jam w/ Jason</span></div>
  </div>
''')

    story = ''.join(f'<p>{p}</p>' for p in paras)
    duo_html = ''
    if duo:
        duo_html = '<div class="duo">' + ''.join(
            f'<div><h3>{html.escape(n)}</h3><div class="role">{html.escape(r)}</div><p>{html.escape(d)}</p></div>' for n, r, d in duo) + '</div>'
    facts_html = ''.join(f'<div class="fact"><h3>{html.escape(t)}</h3><p>{html.escape(d)}</p></div>' for t, d in facts)
    follow_html = ''
    if follow:
        follow_html = f'''<div class="follow"><h2>{html.escape(follow[0])}</h2>{f'<div class="handle">{html.escape(follow[1])}</div>' if follow[1] else ''}
      <ul>{''.join(f'<li><a href="{html.escape(h, quote=True)}" target="_blank" rel="noopener">{html.escape(t.title() if t.isupper() else t)}</a></li>' for h, t in follow[2])}</ul></div>'''
    out.append(f'''  <div class="story-grid">
    <div class="story">
      <h2 class="hd">{html.escape(bio_head)}</h2>
      {story}
      {duo_html}
    </div>
    <aside class="rail">
      {f'<div class="glance"><h2>At a glance</h2>{facts_html}</div>' if facts else ''}
      {follow_html}
    </aside>
  </div>
''')
    if perfs:
        cards = ''.join(f'''<div><div class="embed">{iframe_html(f, facade=True)}</div><div class="cap"><strong>{html.escape(t)}</strong><span>{html.escape(m)}</span></div></div>''' for f, t, m in perfs)
        out.append(f'''  <section class="sec" aria-labelledby="perf-title">
    <div class="sec-head"><h2 class="hd" id="perf-title">More from the session</h2></div>
    <div class="vgrid">{cards}</div>
  </section>
''')
    if iv_frames or (iv_recap and lead and lead[1] == 'The interview'):
        vid = f'<div class="embed">{iframe_html(iv_frames[0], facade=True)}</div>' if iv_frames else ''
        if iv_frames:
            out.append(f'''  <section class="sec" aria-labelledby="iv-title">
    <div class="interview">
      <div class="copy"><h2 class="hd" id="iv-title" style="font-size:38px;margin:0">The interview</h2><div class="kicker" style="margin:8px 0 16px">On Jam w/ Jason</div>{iv_recap}</div>
      <div class="vid">{vid}</div>
    </div>
  </section>
''')
    if lead and lead[1] == 'The interview' and iv_recap:
        # put the recap under the story when the interview is the lead video
        out.insert(-1 if not perfs else -2, '')
    EXTRA_EP = {'cloe-hubbard': ('4gK3BNvnzERDexYOCavobN', 'Cloē Hubbard on Jam w/ Jason')}
    if slug in EXTRA_EP and not any(k == 'episode' for k, _ in spot):
        eid, et = EXTRA_EP[slug]
        spot.insert(0, ('episode', {'src': f'https://open.spotify.com/embed/episode/{eid}?utm_source=generator&theme=0', 'title': et, 'height': '232'}))
    if spot:
        cols = ''
        for kind, f in spot:
            label = 'The episode on Jam w/ Jason' if kind == 'episode' else f'{name} on Spotify'
            cols += f'<div><div class="k">{html.escape(label)}</div>{iframe_html(f)}</div>'
        out.append(f'''  <section class="sec" aria-labelledby="listen-title">
    <div class="sec-head"><h2 class="hd" id="listen-title">Listen</h2></div>
    <div class="listen-row">{cols}</div>
  </section>
''')
    if more:
        tiles = ''.join(f'''<a href="/{h.lstrip('/')}" class="tile"><div class="pic">{f'<img src="/{img.lstrip("/")}" alt="{html.escape(n)} performing live at CDF Music Group" loading="lazy">' if img and not img.startswith('http') else (f'<img src="{img}" alt="{html.escape(n)}" loading="lazy">' if img else '')}</div><h3 class="hd">{html.escape(n)}</h3><p class="dek">{html.escape(g)}</p></a>''' for h, n, g, img in more)
        out.append(f'''  <section class="sec" aria-labelledby="more-title" style="border-bottom:none">
    <div class="sec-head"><h2 class="hd" id="more-title">More sessions</h2><a href="/sessions" class="lk" style="font-weight:600">Every session</a></div>
    <div class="more-grid">{tiles}</div>
  </section>
''')
    out.append('</div>\n</article>\n')
    # interview recap when interview is the lead: append under story paragraphs
    body = ''.join(out)
    if lead and lead[1] == 'The interview' and iv_recap:
        body = body.replace('</div>\n    <aside class="rail">',
                            f'<div style="margin-top:28px;border-top:1px solid var(--ink);padding-top:16px"><div class="kicker">About the interview</div>{iv_recap.replace("<p>", "<p style=\"margin-top:8px\">")}</div>\n    </div>\n    <aside class="rail">', 1)
    return chrome.page(meta, body, active='sessions', css=CSS + f':root{{--accent:{accent}}}\n')


if __name__ == '__main__':
    import os
    os.makedirs(OUT, exist_ok=True)
    slugs = sys.argv[1:] or [f.split('/')[-1][:-5] for f in sorted(glob.glob(f'{SRC}/*.html')) if 'class="bio"' in open(f).read()]
    for sl in slugs:
        _o = build(sl).replace('Microspoce', 'Microscope')
        _nm = html.unescape(re.sub(r'<[^>]+>', '', re.search(r'<h1[^>]*>(.*?)</h1>', _o, re.S).group(1))).strip()
        _o = re.sub(r'(<iframe [^>]*?)title=""', lambda m: m.group(1) + 'title="' + html.escape(_nm.title() if _nm.isupper() else _nm) + ' video, CDF Music Group"', _o)
        open(f'{OUT}/{sl}.html', 'w').write(_o)
        print('built', sl)
