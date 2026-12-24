import re, sys, html
from bs4 import BeautifulSoup
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from paths import BUILD, ROOT, SRC
import chrome
from build_artists import dehyphen, nomid, txt

s = BeautifulSoup(open(f'{SRC}/sessions.html').read(), 'html.parser')
meta = chrome.meta_from(s)
meta = re.sub(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")([^"]*)',
              lambda m: m.group(1) + dehyphen(m.group(2)), meta)

cards = []
for c in s.select('#grid .artist-card'):
    href = re.search(r"window.location='([^']+)'", c.get('onclick', '')).group(1).replace('.html', '')
    bg = c.select_one('.card-bg')
    img = re.search(r"url\('([^']+)'\)", bg.get('style', '')).group(1) if bg and 'url(' in bg.get('style', '') else ''
    genre = nomid(txt(c.select_one('.card-genre')))
    feat = 'featured-card' in c.get('class', [])
    genre = re.sub(r',?\s*Featured Session$', '', genre)
    badge = txt(c.select_one('.remote-badge'))
    cards.append(dict(href=href, img=img, name=txt(c.select_one('.card-artist')), genre=genre,
                      detail=txt(c.select_one('.card-detail')), cta=txt(c.select_one('.card-cta')).capitalize(),
                      tags=c.get('data-tags', ''), feat=feat, badge=badge))
print(len(cards), 'cards')

filters = [(re.search(r"filterCards\('([^']+)'", b['onclick']).group(1), txt(b)) for b in s.select('.filter-btn')]


import os
PHOTOS = ROOT
FOCAL = {'alborn': '34%', 'little-victory': '14%', 'river-shook': '30%', 'river-glen': '18%', 'simon-cropp': '20%', '36-hour-band': '66%', 'the-last-revel': '16%', 'cloe-hubbard': '41%'}  # vertical position of the face in new photos


YT_FALLBACK = ''' onload="if(this.naturalWidth&lt;=120)this.src=this.src.replace('maxresdefault','hqdefault')" onerror="if(this.src.indexOf('maxres')>-1){this.src=this.src.replace('maxresdefault','hqdefault')}else{this.style.visibility='hidden'}"'''


def lead_video(slug, img=''):
    m = re.search(r'/vi/([A-Za-z0-9_-]{11})/', img)
    if m:
        return m.group(1)
    ids = re.findall(r'youtube(?:-nocookie)?\.com/embed/([A-Za-z0-9_-]{11})', open(f'{ROOT}/{slug}.html').read())
    return ids[0] if ids else None


def pic(c):
    vid = lead_video(c['href'], c['img'])
    alt = html.escape(c['name']) + ' at CDF Music Group'
    if vid:
        return f'<img src="https://i.ytimg.com/vi/{vid}/maxresdefault.jpg" alt="{alt}" loading="lazy"{YT_FALLBACK}>'
    src = '/' + c['img'].lstrip('/')
    return f'<img src="{src}" alt="{alt}" loading="lazy" style="object-position:center 22%">'


items = ''
for c in cards:
    badge = f'<span class="badge">{html.escape(c["badge"].capitalize())}</span>' if c['badge'] else ''
    items += f'''
    <a href="/{c['href']}" class="card tile{' feat' if c['feat'] else ''}" data-tags="{c['tags']}">
      <div class="pic">{pic(c)}{badge}</div>
      <h2 class="hd">{html.escape(c['name'])}</h2>
      <div class="genre">{html.escape(c['genre'])}</div>
      <p class="dek">{html.escape(c['detail'])}</p>
    </a>'''

fbtns = ''.join(f'<button type="button" aria-pressed="{"true" if k == "all" else "false"}" data-f="{k}">{html.escape(t.capitalize() if t.isupper() else t)}</button>' for k, t in filters)

CSS = r'''
.page-head .hd{font-size:clamp(56px,8vw,104px)}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin-top:24px}
.filters button{font:inherit;font-weight:600;font-size:15px;padding:9px 14px;border:1px solid var(--ink);background:transparent;color:var(--ink);cursor:pointer;transition:background-color .2s ease,color .2s ease}
.filters button:hover{background:var(--paper-2)}
.filters button[aria-pressed="true"]{background:var(--ink);color:var(--paper);box-shadow:inset 0 -3px 0 var(--blue)}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:40px var(--gap);padding:36px 0 56px}
.card{display:block;min-width:0}
.card .pic{position:relative;aspect-ratio:16 / 9;overflow:hidden;background:var(--studio)}
.card .pic img{width:100%;height:100%;object-fit:cover;color:transparent}
.card.feat{grid-column:span 2}
.card.feat .pic{aspect-ratio:16 / 9}
.card .hd{font-size:26px;margin-top:12px}
.card.feat .hd{font-size:40px}
.genre{font-size:14px;font-weight:600;color:var(--ink-2);margin-top:4px}
.card .dek{font-size:15px;margin-top:6px}
.badge{position:absolute;left:10px;top:10px;background:var(--paper);color:var(--ink);font-size:13px;font-weight:600;padding:3px 8px}
.card.hide{display:none}
.pod{display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap;background:var(--paper-2);padding:28px 32px;margin-bottom:56px}
.pod .hd{font-size:34px}
.pod p{margin:6px 0 0;color:var(--ink-2);font-size:16px}
@media (max-width:1100px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:900px){
  .grid{grid-template-columns:minmax(0,1fr);gap:28px;padding-top:24px}
  .card .hd{font-size:22px}
  .card.feat{grid-column:1 / -1}
  .card.feat .hd{font-size:32px}
  .pod{padding:22px 18px}
}
'''

body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">Sessions</h1>
    <p>Every artist. Every session. Original music only, filmed live in our studio or recorded remote.</p>
    <div class="filters" role="group" aria-label="Filter sessions">{fbtns}</div>
  </div>
  <div class="grid" id="grid">{items}
  </div>
  <div class="pod">
    <div><h2 class="hd">Jam w/ Jason, the podcast</h2><p>Every interview is also on Spotify, Apple Podcasts and every major podcast app.</p></div>
    <a href="/podcast" class="btn btn-ink">Listen to the podcast</a>
  </div>
</div>
'''
script = '''
<script>
// SESSIONS FILTER
document.querySelectorAll('.filters button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.filters button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  const f = b.dataset.f;
  document.querySelectorAll('#grid .card').forEach(c => {
    c.classList.toggle('hide', f !== 'all' && !c.dataset.tags.split(' ').includes(f));
  });
}));
</script>
'''
open(ROOT + '/sessions.html', 'w').write(chrome.page(meta, body, active='sessions', css=CSS, extra_scripts=script))
print('built sessions')
