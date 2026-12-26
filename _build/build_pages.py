import re, sys, html, glob
from bs4 import BeautifulSoup
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from paths import BUILD, ROOT, SRC
import chrome
from build_artists import dehyphen, clean_text, txt, nomid

OUT = ROOT


def soup(n):
    return BeautifulSoup(open(f'{SRC}/{n}.html').read(), 'html.parser')


def meta_of(n, s=None):
    s = s or soup(n)
    m = chrome.meta_from(s)
    m = re.sub(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")([^"]*)',
               lambda x: x.group(1) + dehyphen(x.group(2)).replace('Shannon, IL', 'Illinois'), m)
    return m


COMMON = r'''
.page-head .eyebrow{font-size:15px;font-weight:600;color:var(--ink-2);margin-bottom:14px}
.page-head .actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}
.two{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:32px}
.two .l{grid-column:1 / span 5;min-width:0}
.two .r{grid-column:7 / span 6;min-width:0}
.prose p{margin:0 0 16px;font-size:18px;line-height:1.65;max-width:680px}
.prose strong{font-weight:600}
.list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 var(--gap)}
.list.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.item{padding:18px 0;border-top:1px solid var(--ink)}
.item h3{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:24px;line-height:1;margin:0}
.item p{margin:8px 0 0;font-size:16px;color:var(--ink-2)}
.item .num{font-size:14px;font-weight:600;color:var(--ink-2);margin-bottom:8px}
.item .note{display:inline-block;margin-top:10px;font-size:14px;font-weight:600;box-shadow:inset 0 -2px 0 var(--blue)}
.callout{background:var(--paper-2);padding:28px 32px}
.callout .hd{font-size:clamp(30px,3.6vw,46px)}
.callout p{margin:12px 0 0;color:var(--ink-2);max-width:640px}
.linkgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.linkgrid a{display:block;border:1px solid var(--ink);padding:14px 16px;transition:background-color .2s ease,color .2s ease}
.linkgrid a:hover{background:var(--ink);color:var(--paper)}
.linkgrid a span{display:block;font-size:13px;font-weight:600;opacity:.75}
.linkgrid a strong{display:block;font-weight:600;font-size:17px}
.person{display:grid;grid-template-columns:120px minmax(0,1fr);gap:20px;align-items:center}
.person .pic{aspect-ratio:1 / 1;overflow:hidden;background:var(--studio)}
.person .pic img{width:100%;height:100%;object-fit:cover;object-position:center 12%}
.person h2,.person h3{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:28px;line-height:1;margin:0}
.person .role{font-size:15px;color:var(--ink-2);margin-top:4px}
.ig{display:inline-block;margin-top:8px;font-size:15px;font-weight:600;color:var(--ink);box-shadow:inset 0 -2px 0 var(--blue)}
@media (max-width:900px){
  .two .l,.two .r{grid-column:1 / -1}
  .list,.list.three{grid-template-columns:minmax(0,1fr)}
  .linkgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .callout{padding:22px 18px}
  .prose p{font-size:17px}
}
'''


def items(rows, cls='list', numbered=False, notes=False):
    out = f'<div class="{cls}">'
    for i, r in enumerate(rows, 1):
        t, d = r[0], r[1]
        num = f'<div class="num">{i:02d}</div>' if numbered else ''
        note = f'<span class="note">{html.escape(r[2])}</span>' if notes and len(r) > 2 and r[2] else ''
        out += f'<div class="item">{num}<h3>{html.escape(t)}</h3><p>{html.escape(d)}</p>{note}</div>'
    return out + '</div>'


def pairs(s, tsel, dsel):
    return list(zip([txt(x) for x in s.select(tsel)], [txt(x) for x in s.select(dsel)]))


def write(name, page):
    open(f'{OUT}/{name}.html', 'w').write(page)
    print('built', name)


# ---------------------------------------------------------------- PODCAST
def podcast():
    s = soup('podcast')
    pillars = pairs(s, '.show-pillar-title', '.show-pillar-desc')
    platforms = [(a['href'], txt(a.select_one('.listen-platform')), txt(a.select_one('.listen-name'))) for a in s.select('a.listen-item')]
    # guests: every artist page with an interview, in Sessions page order
    order = [re.search(r"window.location='([^']+)'", c.get('onclick', '')).group(1).replace('.html', '') for c in soup('sessions').select('#grid .artist-card')]
    genres = {re.search(r"window.location='([^']+)'", c.get('onclick', '')).group(1).replace('.html', ''): nomid(txt(c.select_one('.card-genre'))).replace(', Featured Session', '') for c in soup('sessions').select('#grid .artist-card')}
    guests = []
    for slug in order:
        a = soup(slug)
        if a.select_one('section.interview iframe'):
            rec = a.select_one('section.interview p')
            guests.append((slug, txt(a.select_one('.hero-name')), genres.get(slug, ''), txt(rec)))
    latest = [
        ('Dec 11, 2026', 'How one video changed everything for an independent artist', 'Cloē Hubbard', 'https://open.spotify.com/episode/4gK3BNvnzERDexYOCavobN'),
        ('Oct 14, 2026', 'Why River blew up the band to start over', 'River Shook', 'https://open.spotify.com/episode/1RTt27eTgQZ0rg8yhaSeDC'),
        ('Aug 24, 2026', 'The Ryman, the Opry, and the road back', 'The Last Revel', 'https://open.spotify.com/episode/2MEOruLhsPy1U2iBrCyD7A'),
        ('Jul 29, 2026', 'The day before Kauffman Stadium', 'Jelly Roll&#8217;s 36 Hour Band', 'https://open.spotify.com/episode/0jbeHd1Hd02Lz7KJEDsdIm'),
    ]
    css = COMMON + r'''
.cover{aspect-ratio:1 / 1;max-width:420px;background:var(--studio);overflow:hidden}
.cover img{width:100%;height:100%;object-fit:cover}
img[height]{height:auto}
.eps{border-top:1px solid var(--ink)}
.ep{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:16px;align-items:center;padding:16px 0;border-bottom:1px solid var(--rule)}
.ep-play{width:40px;height:40px;border-radius:50%;border:1.5px solid var(--blue);color:var(--blue);display:flex;align-items:center;justify-content:center;transition:background-color .2s ease,color .2s ease}
.ep:hover .ep-play{background:var(--blue);color:var(--ink)}
.ep-title{display:block;font-weight:600;font-size:18px;line-height:1.25}
.ep-sub{display:block;color:var(--ink-2);font-size:15px}
.ep-date{font-size:15px;color:var(--ink-2);white-space:nowrap}
.guests{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap)}
.guest{display:block;padding:16px 0;border-top:1px solid var(--rule)}
.guest strong{display:block;font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:24px;line-height:1}
.guest span{display:block;font-size:14px;font-weight:600;color:var(--ink-2);margin-top:4px}
.guest p{margin:6px 0 0;font-size:15px;color:var(--ink-2);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
@media (max-width:900px){.guests{grid-template-columns:minmax(0,1fr)}.ep-date{display:none}.ep{grid-template-columns:44px minmax(0,1fr)}}
'''
    play = '<span class="ep-play" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg></span>'
    eps = ''.join(f'<a href="{u}" class="ep" target="_blank" rel="noopener">{play}<span style="min-width:0"><span class="ep-title">{t}</span><span class="ep-sub">Jam w/ Jason with {g}</span></span><span class="ep-date">{d}</span></a>' for d, t, g, u in latest)
    gl = ''.join(f'<a href="/{sl}" class="guest tile"><strong>{html.escape(n)}</strong><span>{html.escape(g)}</span><p>{html.escape(r)}</p></a>' for sl, n, g, r in guests)
    pl = ''.join(f'<a href="{h}" target="_blank" rel="noopener"><span>{html.escape(k)}</span><strong>{html.escape(n)}</strong></a>' for h, k, n in platforms)
    body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">Jam w/ Jason</h1>
    <p>Long form conversations with original artists. The same interviews from the CDF studio, wherever you listen.</p>
    <div class="actions"><a href="https://open.spotify.com/show/1cUt0AZMlUQqe6rze3kmJK" class="btn btn-ink" target="_blank" rel="noopener">Listen on Spotify</a><a href="#listen" class="btn btn-line">Every platform</a></div>
  </div>
  <section class="sec two" aria-labelledby="about-show">
    <div class="l"><div class="cover"><img src="/podcast-cover.webp" alt="Jam w/ Jason podcast cover" width="600" height="600"></div></div>
    <div class="r prose">
      <h2 class="hd" id="about-show" style="font-size:clamp(34px,4vw,48px);margin-bottom:18px">Two musicians. One conversation.</h2>
      <p>Jam w/ Jason is a long form interview series built around a simple idea: give original artists the time and space to tell their story properly. No five minute highlight reel. No press ready answers. Just a real conversation between two people who care about original music.</p>
      <p>Every episode is filmed as part of a CDF studio session and pushed to every major podcast platform, so the conversation reaches listeners wherever they are.</p>
      <p>Hosted by <strong>Jason Mlakar</strong>. <a href="https://www.instagram.com/jasonmlakar" target="_blank" rel="noopener" class="ig lk">Follow Jason on Instagram, @jasonmlakar</a></p>
    </div>
  </section>
  <section class="sec" aria-label="The show">{items(pillars, 'list')}</section>
  <section class="sec" aria-labelledby="latest-title">
    <div class="sec-head"><h2 class="hd" id="latest-title">Latest episodes</h2><a href="https://open.spotify.com/show/1cUt0AZMlUQqe6rze3kmJK" class="lk" style="font-weight:600" target="_blank" rel="noopener">Every episode on Spotify</a></div>
    <div class="eps">{eps}</div>
  </section>
  <section class="sec" aria-labelledby="guests-title">
    <div class="sec-head"><h2 class="hd" id="guests-title">Guests</h2></div>
    <div class="guests">{gl}</div>
  </section>
  <section class="sec" id="listen" aria-labelledby="listen-title" style="border-bottom:none">
    <div class="sec-head"><h2 class="hd" id="listen-title">Listen anywhere</h2></div>
    <div class="linkgrid">{pl}</div>
  </section>
</div>
'''
    write('podcast', chrome.page(meta_of('podcast', s), body, active='podcast', css=css))


# ---------------------------------------------------------------- ABOUT
def about():
    s = soup('about')
    whatwe = pairs(s, '.format-item-title', '.format-item-desc')
    plats = pairs(s, '.platform-name', '.platform-desc')
    jam = pairs(s, '.jam-fact-title', '.jam-fact-desc')
    links = {'YouTube': 'https://www.youtube.com/@CDFmusicgroup', 'Instagram': 'https://www.instagram.com/cdfmusicgroup',
             'Facebook': 'https://www.facebook.com/profile.php?id=61581557305077', 'TikTok': 'https://www.tiktok.com/@cdfmusicgroup'}
    pl = ''.join(f'<a href="{links.get(n, "#")}" target="_blank" rel="noopener" class="item" style="display:block"><h3>{html.escape(n)}</h3><p>{html.escape(d)}</p></a>' for n, d in plats)
    css = COMMON + r'''
.team{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap)}
.team .person{align-items:start}
.platforms{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 var(--gap)}
.platforms a.item:hover h3{box-shadow:inset 0 -3px 0 var(--blue)}
@media (max-width:900px){.team,.platforms{grid-template-columns:minmax(0,1fr)}}
'''
    body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">The story behind CDF</h1>
    <p>An independent live music platform built by a musician who wanted to give original artists the kind of platform they deserve.</p>
  </div>
  <section class="sec two" aria-labelledby="story-title">
    <div class="l">
      <div class="team">
        <div class="person" style="grid-template-columns:minmax(0,1fr);gap:12px"><div class="pic" style="aspect-ratio:4 / 5"><img src="/headshot.webp" alt="Jason Mlakar"></div><div><h2>Jason Mlakar</h2><div class="role">Founder and Creative Director</div><a href="https://www.instagram.com/jasonmlakar" target="_blank" rel="noopener" class="ig lk">@jasonmlakar on Instagram</a></div></div>
        <div class="person" style="grid-template-columns:minmax(0,1fr);gap:12px"><div class="pic" style="aspect-ratio:4 / 5"><img src="/scott-clements.webp" alt="Scott Clements"></div><div><h2>Scott Clements</h2><div class="role">Sound Engineer</div><a href="https://www.instagram.com/harmonic.bloom" target="_blank" rel="noopener" class="ig lk">@harmonic.bloom on Instagram</a></div></div>
      </div>
    </div>
    <div class="r prose">
      <h2 class="hd" id="story-title" style="font-size:clamp(34px,4vw,48px);margin-bottom:18px">Where it came from</h2>
      <p>CDF Music Group started with a simple frustration: original artists don&#8217;t get enough room. Cover bands fill the bars, streaming algorithms favor the familiar, and the independent musician grinding out real original music rarely gets a platform that treats them like the artist they are.</p>
      <p><strong>Jason Mlakar</strong> built CDF to fix that. A musician himself, Jason created a studio where original artists can come in, perform their own music, tell their own story, and leave with something that actually captures who they are on film.</p>
      <p>Behind the sound is <strong>Scott Clements</strong>, CDF&#8217;s sound engineer and a musician in his own right. Scott holds a Master&#8217;s degree in Jazz and Commercial Music from the University of Denver and brings years of professional experience as a multi instrumentalist, arranger and music educator to every session. His ear for live sound is a core part of what makes CDF recordings feel the way they do.</p>
      <p>No covers. No compromise. Just the music and the conversation behind it.</p>
    </div>
  </section>
  <section class="sec" aria-labelledby="what-title">
    <div class="sec-head"><h2 class="hd" id="what-title">What we do</h2></div>
    <p style="margin:0 0 24px;color:var(--ink-2);max-width:680px">Every CDF session is built around one thing: giving the artist the space to be fully themselves. The format is stripped down on purpose. No overdubs, no heavy production, no gimmicks.</p>
    {items(whatwe, 'list three')}
  </section>
  <section class="sec" aria-labelledby="find-title">
    <div class="sec-head"><h2 class="hd" id="find-title">Where you find us</h2></div>
    <div class="platforms">{pl}</div>
  </section>
  <section class="sec two" aria-labelledby="jam-title" style="border-bottom:none">
    <div class="l prose">
      <h2 class="hd" id="jam-title" style="font-size:clamp(34px,4vw,48px);margin-bottom:18px">Jam w/ Jason</h2>
      <p>The interview series at the heart of CDF. A long form conversation between Jason and the artist, with no script, no approved questions and no PR filter. Just two musicians talking about the work.</p>
      <p>Every Jam w/ Jason interview is also a podcast episode on Spotify, Apple Podcasts and every major platform.</p>
      <a href="/podcast" class="btn btn-ink" style="margin-top:8px">Listen to the podcast</a>
    </div>
    <div class="r">{items(jam, 'list')}</div>
  </section>
</div>
'''
    write('about', chrome.page(meta_of('about', s), body, active='about', css=css))


# ---------------------------------------------------------------- SPONSORSHIP
def sponsorship():
    s = soup('sponsorship')
    aud = pairs(s, '.audience-title', '.audience-desc')
    what = pairs(s, '.what-title', '.what-desc')
    fm = list(zip([txt(x) for x in s.select('.format-title')], [txt(x) for x in s.select('.format-desc')], [txt(x) for x in s.select('.format-note')]))
    sup = [(a['href'], txt(a)) for a in s.select('a.supporter-name')]
    css = COMMON + r'''
.supporters{display:flex;flex-wrap:wrap;gap:10px 28px;align-items:baseline}
.supporters a{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:clamp(28px,3.4vw,44px);line-height:1}
.supporters a:hover{box-shadow:inset 0 -4px 0 var(--blue)}
'''
    supl = ''.join(f'<a href="{h}" target="_blank" rel="noopener">{html.escape(n)}</a>' for h, n in sup)
    body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">Put your brand in the room</h1>
    <p>CDF Music Group works with brands that belong in a room with original artists and the people who love them. If that sounds like you, let&#8217;s talk.</p>
    <div class="actions"><a href="/contact" class="btn btn-ink">Get in touch</a><a href="mailto:jason@cdfmusicgroup.com" class="btn btn-line">Email Jason</a></div>
  </div>
  <section class="sec two" aria-labelledby="aud-title">
    <div class="l prose">
      <h2 class="hd" id="aud-title" style="font-size:clamp(34px,4vw,48px);margin-bottom:18px">Who&#8217;s watching</h2>
      <p>CDF&#8217;s audience is not passive. These are people who follow artists, go to live shows, seek out original music and care about the craft. They subscribe, share and show up.</p>
      <p>They are musicians, singer songwriters and serious music fans. The kind of people who notice what&#8217;s in the room: on the desk, on the mic stand, on the shelf behind the artist.</p>
    </div>
    <div class="r">{items(aud, 'list')}</div>
  </section>
  <section class="sec" aria-labelledby="get-title">
    <div class="sec-head"><h2 class="hd" id="get-title">What you get</h2></div>
    <p style="margin:0 0 24px;color:var(--ink-2);max-width:680px">Every partnership is different and built around what makes sense for your brand. Here&#8217;s what CDF brings to the table in any arrangement.</p>
    {items(what, 'list three', numbered=True)}
  </section>
  <section class="sec" aria-label="Why it matters">
    <div class="callout"><h2 class="hd">Every sponsorship goes back into the platform</h2>
    <p>When you partner with CDF, your dollars are not going to overhead or profit. Every sponsorship is reinvested in the platform: better production, more sessions, wider distribution, and more exposure for the independent artists who deserve it. Supporting CDF means supporting the artists on screen.</p></div>
  </section>
  <section class="sec" aria-labelledby="ways-title">
    <div class="sec-head"><h2 class="hd" id="ways-title">Ways to work together</h2></div>
    <p style="margin:0 0 24px;color:var(--ink-2);max-width:680px">Every arrangement is custom. These are starting points. Reach out and we&#8217;ll find what fits.</p>
    {items(fm, 'list', numbered=True, notes=True)}
  </section>
  <section class="sec two" aria-labelledby="pod-title">
    <div class="l"><h2 class="hd" id="pod-title" style="font-size:clamp(30px,3.6vw,44px)">Jam w/ Jason reaches listeners too</h2></div>
    <div class="r"><p style="margin:0 0 18px;font-size:18px">Every interview goes out on Spotify, Apple Podcasts and every major platform. Sponsorship can extend to the podcast, so your brand reaches the same audience wherever they listen.</p><a href="/podcast" class="lk" style="font-weight:600">About the podcast</a></div>
  </section>
  <section class="sec" aria-labelledby="sup-title">
    <div class="kicker" id="sup-title" style="margin-bottom:14px">Current supporters</div>
    <div class="supporters">{supl}</div>
  </section>
  <section class="sec" aria-labelledby="fit-title" style="border-bottom:none">
    <div class="callout" style="background:var(--ink);color:var(--paper)"><h2 class="hd" id="fit-title" style="color:var(--paper)">Let&#8217;s find what fits</h2>
    <p style="color:var(--paper)">No rate card, no package picker. Reach out, tell us about your brand, and we&#8217;ll have a real conversation about what makes sense.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px"><a href="/contact" class="btn" style="background:var(--paper);color:var(--ink);border-color:var(--paper);box-shadow:inset 0 -3px 0 var(--blue)">Get in touch</a><a href="/about" class="btn" style="color:var(--paper);border-color:var(--paper)">Learn about CDF</a></div></div>
  </section>
</div>
'''
    write('sponsorship', chrome.page(meta_of('sponsorship', s), body, active='', css=css, apply=False))


# ---------------------------------------------------------------- SUBMIT
def submit():
    s = soup('submit')
    rules = [txt(x) for x in s.select('.rule-text')]
    fmts = pairs(s, '.format-option-title', '.format-option-desc')
    consent = txt(s.select_one('.consent-desc'))
    css = COMMON + r'''
.apply-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:40px;padding:40px 0 64px}
.apply-info{grid-column:1 / span 6;min-width:0}
.apply-form{grid-column:8 / span 5;min-width:0}
.apply-info h2{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:30px;line-height:1;margin:0 0 12px}
.apply-info p{margin:0 0 14px;font-size:17px;color:var(--ink-2)}
.apply-info .block{padding:22px 0;border-top:1px solid var(--ink)}
.rules{list-style:none;margin:0;padding:0;counter-reset:r}
.rules li{padding:10px 0 10px 36px;border-bottom:1px solid var(--rule);position:relative;font-size:16px}
.rules li::before{counter-increment:r;content:counter(r,decimal-leading-zero);position:absolute;left:0;top:11px;font-size:14px;font-weight:600;color:var(--ink-2)}
.formbox{background:var(--paper-2);border-top:3px solid var(--blue);padding:26px 24px 28px;position:sticky;top:20px}
.formbox .hd{font-size:32px;margin-bottom:18px}
.f{margin-bottom:14px}
.f .field{background:var(--paper)}
.f-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.req{color:var(--ink-2)}
fieldset{border:0;margin:6px 0 16px;padding:0}
legend{font-size:14px;font-weight:600;margin-bottom:6px}
.consent p{font-size:14px;color:var(--ink-2);margin:0 0 10px}
.radio{display:flex;gap:18px;flex-wrap:wrap}
.radio label{display:flex;gap:8px;align-items:center;font-size:16px;cursor:pointer}
.radio input{width:18px;height:18px;accent-color:var(--ink)}
.success p a{color:var(--ink)}
.success .follow-btn{display:inline-block;width:auto;padding:13px 22px;margin-top:6px;color:var(--paper)}
.radio-stack{flex-direction:column;gap:10px}
.kind{margin:0 0 18px;padding:0 0 16px;border-bottom:1px solid var(--rule)}
.hint{font-size:14px;color:var(--ink-2);margin:6px 0 0}
.formbox .btn{width:100%;padding:14px 0;text-align:center}
.form-msg{font-size:15px;font-weight:600;margin-top:10px}
.form-msg:empty{display:none}
.success{display:none;padding:10px 0}
.success h3{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:30px;line-height:1;margin:0}
.success p{margin:10px 0 0;color:var(--ink-2)}
@media (max-width:900px){.apply-info,.apply-form{grid-column:1 / -1}.formbox{position:static}.apply-form{order:-1}.f-row{grid-template-columns:minmax(0,1fr)}}
'''
    rl = ''.join(f'<li>{html.escape(r)}</li>' for r in rules)
    fp = ''.join(f'<p><strong style="color:var(--ink)">{html.escape(t)}.</strong> {html.escape(d)}</p>' for t, d in fmts)
    body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">Apply for a session</h1>
    <p>CDF features original artists only. If you write and perform your own music and want a platform that treats your work seriously, we want to hear from you. Have a song for our Spotify playlist? Pick the playlist option in the form. It&#8217;s free.</p>
  </div>
  <div class="apply-grid">
    <div class="apply-info">
      <div class="block" style="border-top:none;padding-top:0">
        <h2>What to know</h2>
        <p>CDF Music Group features original artists only. No cover artists, no tribute acts. If your set mixes originals and covers we are still interested, but the session itself focuses on your original material.</p>
        <p>Sessions are filmed in our studio in Illinois. Remote interviews are available for artists who can&#8217;t make the trip. Both get the same production care and distribution.</p>
      </div>
      <div class="block"><h2>What we look for</h2><ol class="rules">{rl}</ol></div>
      <div class="block"><h2>How it works</h2>{fp}</div>
    </div>
    <div class="apply-form">
      <div class="formbox">
        <form id="artistForm" novalidate>
          <h2 class="hd">Tell us about your music</h2>
          <fieldset class="kind">
            <legend>What are you applying for? <span class="req">(pick one or both)</span></legend>
            <div class="radio radio-stack"><label><input type="checkbox" name="applyKind" value="session" checked> A session or interview</label><label><input type="checkbox" name="applyKind" value="playlist"> A song for our Spotify playlist</label></div>
          </fieldset>
          <div class="f" id="songField" hidden><label class="field-label" for="songLink">Spotify link to your song <span class="req">(required)</span></label><input class="field" id="songLink" type="url" placeholder="https://open.spotify.com/track/..."><p class="hint">Original songs only. If it fits the CDF Artist Spotlight, we add it and let you know.</p></div>
          <div class="f"><label class="field-label" for="artistName">Artist name <span class="req">(required)</span></label><input class="field" id="artistName" type="text" placeholder="Your name or band name" autocomplete="name" required></div>
          <div class="f"><label class="field-label" for="socialLink">Social media link <span class="req">(required)</span></label><input class="field" id="socialLink" type="text" placeholder="Instagram, Linktree, website" required></div>
          <div class="f-row">
            <div class="f"><label class="field-label" for="artistCity">City <span class="req">(required)</span></label><input class="field" id="artistCity" type="text" placeholder="City" autocomplete="address-level2" required></div>
            <div class="f"><label class="field-label" for="artistState">State or region <span class="req">(required)</span></label><input class="field" id="artistState" type="text" placeholder="State or region" autocomplete="address-level1" required></div>
          </div>
          <div class="f"><label class="field-label" for="artistEmail">Email <span class="req">(required)</span></label><input class="field" id="artistEmail" type="email" placeholder="you@email.com" autocomplete="email" required></div>
          <div class="f"><label class="field-label" for="mediaLink">Photos or clips (optional)</label><input class="field" id="mediaLink" type="text" placeholder="Google Drive or Dropbox folder link"></div>
          <fieldset class="consent">
            <legend>Stay in the loop <span class="req">(required)</span></legend>
            <p>{html.escape(consent)}</p>
            <div class="radio"><label><input type="radio" name="newsletterOptIn" value="Yes" required> Yes</label><label><input type="radio" name="newsletterOptIn" value="No"> Not right now</label></div>
          </fieldset>
          <button type="submit" class="btn btn-ink" id="artistSubmitBtn">Submit application</button>
          <div class="form-msg" id="artistFormMsg" role="status"></div>
        </form>
        <div class="success" id="artistFormSuccess" role="status"><h3>Application received</h3><p>Thanks for applying. We review every submission and will be in touch if it&#8217;s a fit.</p></div>
      </div>
    </div>
  </div>
</div>
'''
    # keep the original form logic, including the exact HubSpot field names and the Yes/No values
    orig = open(f'{SRC}/submit.html').read()
    vals = re.findall(r'name="newsletterOptIn"[^>]*value="([^"]*)"', orig) or re.findall(r'value="([^"]*)"[^>]*name="newsletterOptIn"', orig)
    if len(vals) >= 2:
        body = body.replace('value="Yes" required', f'value="{vals[0]}" required').replace('value="No"', f'value="{vals[1]}"')
    script = '''
<script>
// ARTIST APPLICATION: HubSpot Forms API, same form and fields as before
const artistForm = document.getElementById('artistForm');
const artistSubmitBtn = document.getElementById('artistSubmitBtn');
const artistFormMsg = document.getElementById('artistFormMsg');
const artistFormSuccess = document.getElementById('artistFormSuccess');
const APP_PORTAL_ID = '245925121';
const APP_FORM_GUID = '98f6ae2f-5ad2-4c93-aee5-06a4b2504c0f';
const songField = document.getElementById('songField');
const songLink = document.getElementById('songLink');
function wants(v) { const el = document.querySelector('input[name="applyKind"][value="' + v + '"]'); return !!(el && el.checked); }
function syncKind() {
  const pl = wants('playlist'), se = wants('session');
  songField.hidden = !pl;
  songLink.required = pl;
  artistSubmitBtn.textContent = pl && !se ? 'Submit my song' : 'Submit application';
}
document.querySelectorAll('input[name="applyKind"]').forEach(r => r.addEventListener('change', syncKind));
if (location.hash === '#playlist') {
  document.querySelector('input[name="applyKind"][value="session"]').checked = false;
  document.querySelector('input[name="applyKind"][value="playlist"]').checked = true;
  syncKind();
  requestAnimationFrame(() => artistForm.scrollIntoView({ block: 'start' }));
}
function getHubspotCookie() {
  const match = document.cookie.match(/hubspotutk=([^;]+)/);
  return match ? match[1] : undefined;
}
artistForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const artistName = document.getElementById('artistName').value.trim();
  const socialLink = document.getElementById('socialLink').value.trim();
  const city = document.getElementById('artistCity').value.trim();
  const state = document.getElementById('artistState').value.trim();
  const email = document.getElementById('artistEmail').value.trim();
  const mediaLink = document.getElementById('mediaLink').value.trim();
  const newsletterOptIn = document.querySelector('input[name="newsletterOptIn"]:checked');
  const isPlaylist = wants('playlist'), isSession = wants('session');
  const song = songLink.value.trim();
  if (!isPlaylist && !isSession) {
    artistFormMsg.textContent = 'Pick a session, the playlist, or both.';
    cdfShake(artistForm.querySelector('.kind'));
    return;
  }
  if (!artistName || !socialLink || !city || !state || !email || !newsletterOptIn || (isPlaylist && !song)) {
    artistFormMsg.textContent = 'Please fill out all required fields.';
    ['artistName', 'socialLink', 'artistCity', 'artistState', 'artistEmail'].concat(isPlaylist ? ['songLink'] : []).forEach(id => {
      const el = document.getElementById(id);
      if (!el.value.trim()) cdfShake(el);
    });
    if (!newsletterOptIn) cdfShake(artistForm.querySelector('.consent'));
    const first = artistForm.querySelector('.is-error');
    if (first && first.focus) first.focus();
    return;
  }
  artistSubmitBtn.disabled = true;
  cdfLoading(artistSubmitBtn, true);
  artistFormMsg.textContent = '';
  const fields = [
    { name: 'artist_name', value: artistName },
    { name: 'social_media_links', value: (isPlaylist ? `${isSession ? 'SESSION + ' : ''}PLAYLIST SUBMISSION | Song: ${song} | ` : '') + (mediaLink ? `${socialLink} | Media: ${mediaLink}` : socialLink) },
    { name: 'city', value: city },
    { name: 'state', value: state },
    { name: 'email', value: email },
    { name: 'newsletter_opt_in', value: newsletterOptIn.value }
  ];
  const hutk = getHubspotCookie();
  const context = { pageUri: window.location.href, pageName: document.title };
  if (hutk) context.hutk = hutk;
  try {
    const response = await fetch(
      `https://api.hsforms.com/submissions/v3/integration/submit/${APP_PORTAL_ID}/${APP_FORM_GUID}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields, context }) }
    );
    const responseData = await response.json().catch(() => null);
    if (response.ok) {
      artistForm.style.display = 'none';
      if (isPlaylist) {
        artistFormSuccess.querySelector('h3').textContent = isSession ? 'Application and song received' : 'Song received';
        artistFormSuccess.querySelector('p').innerHTML = (isSession ? 'Thanks for applying. We review every submission and will be in touch if it&#8217;s a fit. ' : '') + 'We listen to every song, and if it fits the playlist we will add it and let you know. Follow the playlist to see it when it lands.</p><p><a href="https://open.spotify.com/playlist/21sRomHSpO3g29gHMU2M6K" target="_blank" rel="noopener" class="btn btn-ink follow-btn">Follow the playlist on Spotify</a>';
      }
      artistFormSuccess.style.display = 'block';
      const h = artistFormSuccess.querySelector('h3');
      if (h) { const t = h.textContent; cdfCheck(h, t); }
    } else {
      const detail = responseData && responseData.message ? ` (${responseData.message})` : '';
      artistFormMsg.textContent = `Something went wrong submitting your application${detail}. Please try again or email us at info@cdfmusicgroup.com.`;
      artistSubmitBtn.disabled = false;
      cdfLoading(artistSubmitBtn, false);
      cdfLoading(artistSubmitBtn, false);
    syncKind();
    }
  } catch (err) {
    artistFormMsg.textContent = 'Something went wrong. Please check your connection and try again, or email us at info@cdfmusicgroup.com.';
    artistSubmitBtn.disabled = false;
    cdfLoading(artistSubmitBtn, false);
    syncKind();
  }
});
</script>
'''
    page = chrome.page(meta_of('submit', s), body, active='', css=css, apply=False, extra_scripts=script)
    for a, z in (('in rural NW Illinois', 'in Illinois'), ('in rural northwest Illinois', 'in Illinois'), ('rural NW Illinois', 'Illinois')):
        page = page.replace(a, z)
    write('submit', page)


# ---------------------------------------------------------------- CONTACT
def contact():
    s = soup('contact')
    reasons = pairs(s, '.reason-title', '.reason-desc')
    socials = [(a['href'], txt(a.select_one('.social-platform')), txt(a.select_one('.social-name'))) for a in s.select('a.social-item')]
    css = COMMON + r'''
.big-mail{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:clamp(30px,4.4vw,58px);line-height:1;overflow-wrap:anywhere;box-shadow:inset 0 -4px 0 var(--blue)}
'''
    sl = ''.join(f'<a href="{h}" target="_blank" rel="noopener"><span>{html.escape(k)}</span><strong>{html.escape(n)}</strong></a>' for h, k, n in socials)
    body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">Let&#8217;s talk</h1>
    <p>Sponsorship, artist questions, or you just want to know more about what we do. Reach out and we&#8217;ll get back to you.</p>
  </div>
  <section class="sec" aria-labelledby="mail-title">
    <div class="kicker" id="mail-title" style="margin-bottom:12px">Email us</div>
    <a href="mailto:info@cdfmusicgroup.com" class="big-mail">info@cdfmusicgroup.com</a>
    <div style="margin-top:22px"><button type="button" class="btn btn-line copy-btn" data-copy="info@cdfmusicgroup.com"><span class="copy-label">Copy email</span></button></div>
  </section>
  <section class="sec" aria-labelledby="why-title">
    <div class="sec-head"><h2 class="hd" id="why-title">We&#8217;re here for all of it</h2></div>
    {items(reasons, 'list')}
  </section>
  <section class="sec" aria-labelledby="follow-title">
    <div class="sec-head"><h2 class="hd" id="follow-title">Find us everywhere</h2></div>
    <div class="linkgrid">{sl}</div>
  </section>
  <section class="sec" aria-label="Jason Mlakar" style="border-bottom:none">
    <div class="person" style="grid-template-columns:160px minmax(0,1fr);max-width:820px">
      <div class="pic"><img src="/headshot.webp" alt="Jason Mlakar"></div>
      <div><h3>Jason Mlakar</h3><div class="role">Founder and Creative Director</div>
      <p style="margin:12px 0 0;color:var(--ink-2)">CDF Music Group is a one person operation built by a musician who wanted to give original artists a platform that takes their work seriously. Every session, every interview and every piece of content comes through Jason directly.</p>
      <p style="margin:12px 0 0"><a href="https://www.instagram.com/jasonmlakar" target="_blank" rel="noopener" class="ig lk">Follow Jason on Instagram, @jasonmlakar</a></p></div>
    </div>
  </section>
</div>
'''
    write('contact', chrome.page(meta_of('contact', s), body, active='', css=css))


# ---------------------------------------------------------------- PAY
def pay():
    s = soup('pay')
    css = COMMON + r'''
.pay-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:32px;padding:40px 0 64px}
.pay-info{grid-column:1 / span 5;min-width:0}
.pay-box{grid-column:7 / span 6;min-width:0}
.steps{list-style:none;margin:0;padding:0}
.steps li{padding:16px 0;border-top:1px solid var(--ink)}
.steps h2,.steps h3{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:24px;line-height:1;margin:0}
.steps p{margin:6px 0 0;color:var(--ink-2);font-size:16px}
.secure{font-size:14px;color:var(--ink-2);margin-top:20px}
.checkout{background:var(--paper-2);border-top:3px solid var(--blue);padding:18px;min-height:420px}
@media (max-width:900px){.pay-info,.pay-box{grid-column:1 / -1}}
'''
    steps = [('Review your service', 'Your agreed session fee is already in the checkout. Nothing to calculate.'),
             ('Add a tip if you want', 'Completely optional. Skip it or choose your own amount.'),
             ('Pay securely', 'Card details go straight to the payment processor. A receipt lands in your inbox.')]
    sl = ''.join(f'<li><h2>{t}</h2><p>{d}</p></li>' for t, d in steps)
    body = f'''<div class="wrap">
  <div class="page-head">
    <h1 class="hd">Settle up</h1>
    <p>Your session fee is set. A tip is never expected, but if you want to add one, it goes straight back into making the next session better.</p>
  </div>
  <div class="pay-grid">
    <div class="pay-info">
      <ol class="steps">{sl}</ol>
      <div style="margin-top:28px;border-top:1px solid var(--ink);padding-top:16px"><div class="kicker">Questions</div>
      <p style="margin:6px 0 0">Email Jason directly at <a href="mailto:jason@cdfmusicgroup.com" class="lk" style="font-weight:600">jason@cdfmusicgroup.com</a></p></div>
      <p class="secure">Secure checkout by HubSpot Payments. CDF never sees or stores your card number.</p>
    </div>
    <div class="pay-box">
      <div class="checkout">
        <!-- Start of Payments Embed Script -->
        <div class="payments-iframe-container" data-src="https://payments-na2.hubspot.com/payments/VMd7fDKw?referrer=PAYMENT_LINK_EMBED&layout=embed-full"></div>
        <script type="text/javascript" src="https://static.hsappstatic.net/payments-embed/ex/PaymentsEmbedCode.js"></script>
        <!-- End of Payments Embed Script -->
      </div>
      <p style="font-size:15px;color:var(--ink-2);margin-top:12px">Checkout not loading? <a href="https://payments-na2.hubspot.com/payments/VMd7fDKw?referrer=PAYMENT_LINK" target="_blank" rel="noopener" class="lk" style="font-weight:600;color:var(--ink)">Open the secure payment page</a></p>
    </div>
  </div>
</div>
'''
    write('pay', chrome.page(meta_of('pay', s), body, active='', css=css, apply=False))


# ---------------------------------------------------------------- CONTEST
def contest():
    s = soup('contest')
    steps = [(txt(st.find('h3')), clean_text(st.select_one('.step-body p'))) for st in s.select('.step')]
    cap = txt(s.select_one('.step-caption'))
    prizes = []
    for tag in s.select('.prize-tag'):
        card = tag.find_parent(lambda t: t.name == 'div' and t.select_one('.prize-title'))
        prizes.append((txt(tag), txt(card.select_one('.prize-title')), txt(card.select_one('.prize-desc')), [clean_text(li) for li in card.select('li')]))
    dates = pairs(s, '.date-label', '.date-value')
    rules = []
    for rb in s.select('.rules-doc .rule-block'):
        h = rb.find('h3')
        num = txt(h.select_one('.rule-num'))
        h.select_one('.rule-num').decompose()
        parts = ''
        for c in rb.find_all(['p', 'ul', 'ol'], recursive=False):
            parts += f'<{c.name}>{clean_text(c)}</{c.name}>'
        rules.append((num, txt(h), parts))
    css = COMMON + r'''
.ended{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;background:var(--ink);color:var(--paper);padding:18px 22px;margin-top:24px}
.ended strong{font-weight:600}
.ended a{color:var(--paper);font-weight:600;box-shadow:inset 0 -2px 0 var(--blue)}
.steps4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 var(--gap)}
.steps4 .item p{font-size:15px}
.cap-tag{display:inline-block;margin-top:10px;background:var(--paper-2);padding:6px 10px;font-size:14px;font-weight:600}
.prizes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap)}
.prize{background:var(--paper-2);padding:24px 24px 26px;border-top:3px solid var(--blue)}
.prize .hd{font-size:34px;margin-top:6px}
.prize p{color:var(--ink-2);margin:10px 0 0}
.prize ul{margin:14px 0 0;padding-left:20px}
.prize li{padding:4px 0}
.dates{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0 var(--gap)}
.dates .item h3{font-size:30px}
.dates .item p{font-weight:600;color:var(--ink);font-size:15px;margin-top:0;margin-bottom:6px}
.rules-list{max-width:820px}
.rule{padding:18px 0;border-top:1px solid var(--rule)}
.rule h3{font-size:18px;font-weight:600;margin:0}
.rule h3 span{color:var(--ink-2);margin-right:10px}
.rule p,.rule li{font-size:16px;color:var(--ink-2)}
.rule p{margin:8px 0 0}
.rule ul{margin:8px 0 0;padding-left:20px}
@media (max-width:900px){.steps4,.prizes,.dates{grid-template-columns:minmax(0,1fr)}}
'''
    stl = '<div class="steps4">' + ''.join(f'<div class="item"><div class="num">Step {i}</div><h3>{html.escape(t)}</h3><p>{p}</p>{f"<span class=cap-tag>{html.escape(cap)}</span>" if i == 2 else ""}</div>' for i, (t, p) in enumerate(steps, 1)) + '</div>'
    pz = '<div class="prizes">' + ''.join(f'<div class="prize"><h3 class="hd">{html.escape(t)}</h3><div class="kicker" style="margin-top:6px">{html.escape(k)}</div><p>{html.escape(d)}</p><ul>{"".join(f"<li>{x}</li>" for x in lis)}</ul></div>' for k, t, d, lis in prizes) + '</div>'
    dt = '<div class="dates">' + ''.join(f'<div class="item"><p>{html.escape(l)}</p><h3>{html.escape(v)}</h3></div>' for l, v in dates) + '</div>'
    rl = '<div class="rules-list">' + ''.join(f'<div class="rule"><h3><span>{n}</span>{html.escape(t)}</h3>{p}</div>' for n, t, p in rules) + '</div>'
    body = f'''<div class="wrap">
  <div class="page-head">
    <div class="eyebrow">CDF Independent Artist Contest, September 2026</div>
    <h1 class="hd">One song. Two winners.</h1>
    <p>Post one original song, performed live. Tag CDF. That is the whole entry. Two winners walk away: one chosen by the audience, one chosen by CDF.</p>
    <div class="ended"><span><strong>This contest has ended.</strong> Thank you to everyone who entered.</span><a href="/winners">Meet the winners</a></div>
  </div>
  <section class="sec" aria-labelledby="enter-title"><div class="sec-head"><h2 class="hd" id="enter-title">How to enter</h2></div>{stl}</section>
  <section class="sec" aria-labelledby="win-title"><div class="sec-head"><h2 class="hd" id="win-title">Two ways to win</h2></div>
    <p style="margin:0 0 24px;color:var(--ink-2);max-width:680px">Two winners, chosen two different ways. One artist takes the People&#8217;s Choice, one takes the CDF Pick. The same artist cannot win both.</p>{pz}</section>
  <section class="sec" aria-labelledby="dates-title"><div class="sec-head"><h2 class="hd" id="dates-title">Key dates</h2></div>{dt}</section>
  <section class="sec" aria-labelledby="rules-title"><div class="sec-head"><h2 class="hd" id="rules-title">Official rules</h2></div>
    <p style="margin:0 0 20px;color:var(--ink-2);max-width:680px">The official rules of the CDF Independent Artist Contest, administered solely by CDF Music Group. By entering, you agree to them.</p>{rl}</section>
  <section class="sec" aria-labelledby="next-title" style="border-bottom:none">
    <div class="callout two" style="align-items:end"><div class="l"><h2 class="hd" id="next-title">Get told when the next contest opens</h2></div>
    <form class="r js-sub" novalidate><label for="next-email" class="field-label">Email</label><div style="display:flex;gap:8px"><input id="next-email" class="field" type="email" name="email" autocomplete="email" placeholder="you@example.com" required><button type="submit" class="btn btn-ink">Notify me</button></div><div class="sub-msg" role="status"></div></form></div>
  </section>
</div>
'''
    write('contest', chrome.page(meta_of('contest', s), body, active='', css=css))


# ---------------------------------------------------------------- WINNERS
def winners():
    s = soup('winners')
    wins = []
    for name_el in s.select('h2.w-name'):
        card = name_el.find_parent(lambda t: t.name in ('section', 'div', 'article') and t.find('img'))
        img = card.find('img')['src']
        paras = ''.join(f'<p>{clean_text(p)}</p>' for p in card.select('p'))
        btns = [(a['href'], txt(a)) for a in card.select('a.btn')]
        wins.append(dict(name=txt(name_el), img=img, tag=txt(card.select_one('.photo-tag')), label=txt(card.select_one('.w-label')),
                         role=nomid(txt(card.select_one('.w-role'))), song=txt(card.select_one('.w-song-title')), paras=paras, btns=btns))
    fin = []
    for n in s.select('.f-name'):
        c = n.parent
        while c and not c.find('a'):
            c = c.parent
        fin.append((txt(n), txt(c.select_one('.f-song')), txt(c.select_one('.f-handle')), [(a['href'], txt(a)) for a in c.find_all('a')]))
    thanks = txt(s.select_one('.thanks'))
    css = COMMON + r'''
.win{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:24px;padding:48px 0;border-bottom:1px solid var(--rule)}
.win .pic{grid-column:1 / span 4;aspect-ratio:4 / 5;overflow:hidden;background:var(--studio);position:relative}
.win .pic img{width:100%;height:100%;object-fit:cover}
.win .pic span{position:absolute;left:12px;top:12px;background:var(--paper);font-size:14px;font-weight:600;padding:4px 10px}
.win .copy{grid-column:6 / span 7;min-width:0}
.win .hd{font-size:clamp(44px,6vw,80px);line-height:.88}
.win .role{font-size:16px;color:var(--ink-2);margin-top:10px}
.song{margin:20px 0;padding:14px 0;border-top:1px solid var(--ink);border-bottom:1px solid var(--rule)}
.song strong{display:block;font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:30px;line-height:1}
.song span{font-size:14px;font-weight:600;color:var(--ink-2)}
.win .copy p{font-size:17px;margin:0 0 14px;max-width:640px}
.win .btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}
.five{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 var(--gap)}
.five .item a{font-weight:600;font-size:15px;margin-right:14px}
@media (max-width:900px){.win .pic{grid-column:1 / -1;max-width:420px}.win .copy{grid-column:1 / -1}.five{grid-template-columns:minmax(0,1fr)}}
'''
    wl = ''
    for i, w in enumerate(wins):
        anchor = 'cdf-pick' if i == 0 else 'peoples-choice'
        btns = ''.join(f'<a href="{h}" target="_blank" rel="noopener" class="btn {"btn-ink" if j == 0 else "btn-line"}">{html.escape(t)}</a>' for j, (h, t) in enumerate(w['btns']))
        wl += f'''<section class="win" id="{anchor}" aria-labelledby="{anchor}-n">
    <div class="pic"><img src="/{w['img']}" alt="{html.escape(w['name'])}" loading="{"eager" if i == 0 else "lazy"}"><span>{html.escape(w['tag'])}</span></div>
    <div class="copy"><h2 class="hd" id="{anchor}-n">{html.escape(w['name'])}</h2><div class="role">{html.escape(w['role'])}</div><div class="kicker" style="margin-top:6px">{html.escape(nomid(w['label']).capitalize().replace('cdf', 'CDF'))}</div>
      <div class="song"><span>Winning song</span><strong>{html.escape(w['song'])}</strong></div>{w['paras']}<div class="btns">{btns}</div></div>
  </section>'''
    fl = '<div class="five">' + ''.join(f'<div class="item"><h3>{html.escape(n)}</h3><p>{html.escape(sg)}</p><p style="font-size:14px">{html.escape(hd)}</p><p>{"".join(f"<a href={chr(34)}{h}{chr(34)} target=_blank rel=noopener class=lk>{html.escape(t)}</a>" for h, t in links)}</p></div>' for n, sg, hd, links in fin) + '</div>'
    body = f'''<div class="wrap">
  <div class="page-head">
    <div class="eyebrow">CDF Independent Artist Contest, 2026</div>
    <h1 class="hd">Meet the winners</h1>
    <p>Two artists. One public vote and one CDF pick. Original songs, performed live, chosen from every entry we received in September.</p>
  </div>
  {wl}
  <section class="sec" id="final-five" aria-labelledby="five-title">
    <div class="sec-head"><h2 class="hd" id="five-title">The rest of the Final Five</h2></div>
    <p style="margin:0 0 24px;color:var(--ink-2);max-width:680px">Narrowing it down was tough. Here are the other three artists who made the Final Five. Give them a listen and a follow.</p>
    {fl}
    <p style="margin:28px 0 0;color:var(--ink-2)">{html.escape(thanks)}</p>
  </section>
  <section class="sec" aria-labelledby="next-title" style="border-bottom:none">
    <div class="callout two" style="align-items:end"><div class="l"><h2 class="hd" id="next-title">Get told when the next contest opens</h2><p>Plus new sessions and interviews.</p></div>
    <form class="r js-sub" novalidate><label for="next-email" class="field-label">Email</label><div style="display:flex;gap:8px"><input id="next-email" class="field" type="email" name="email" autocomplete="email" placeholder="you@example.com" required><button type="submit" class="btn btn-ink">Notify me</button></div><div class="sub-msg" role="status"></div></form></div>
  </section>
</div>
'''
    write('winners', chrome.page(meta_of('winners', s), body, active='', css=css))


if __name__ == '__main__':
    for f in (sys.argv[1:] or ['podcast', 'about', 'sponsorship', 'submit', 'contact', 'pay', 'contest', 'winners']):
        globals()[f]()
