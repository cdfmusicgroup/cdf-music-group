import re, sys, html
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from paths import BUILD, ROOT, SRC
import chrome

OUT = ROOT

# ----------------------------------------------------------------- HOME
s = open(SRC + '/home-template.html').read()
meta = s[s.index('<link rel="canonical"'):s.index('<script>\n  window.si')]
meta = meta.replace('<meta name="theme-color" content="#F3F0EA">\n', '')
home_css = s[s.index('<style>\n/* Hallmark') + len('<style>\n'):s.index('</style>\n</head>')]
# drop the home page's own copies of rules the shared kit already has: keep page specific rules only
keep = []
for line in home_css.split('\n'):
    if line.startswith('/* Hallmark') or line.startswith('/* waive'):
        continue
    keep.append(line)
home_css = '\n'.join(keep)
main = s[s.index('<main>') + 6:s.index('</main>')]

# Voices: off until Scott's first column. Gear takes the full row.
v0 = main.index('    <div class="voices" id="voices">')
v1 = main.index('</section>', v0)
voices_block = main[v0:main.rindex('</div>', v0, v1)]
main = main[:v0] + '    <!-- VOICES: Scott\'s column goes here. Turn on when the first column is written. -->\n  </div>\n' + main[v1:]
main = main.replace('<section class="sec" aria-label="Gear and Voices">', '<section class="sec" aria-label="Gear and tech">')
home_css += '\n.gear{grid-column:1 / -1 !important}\n'

# Playlist: off until the first playlist. A podcast box holds the spot.
p0 = main.index('    <!-- PLAYLIST OF THE MONTH')
p1 = main.index('</div>\n', main.index('<div class="partners" id="playlist">')) + len('</div>\n')
main = main[:p0] + '''    <!-- PLAYLIST: CDF Artist Spotlight on Spotify -->
    <div class="partners" id="playlist">
      <h2 class="hd">CDF Artist Spotlight</h2>
      <p class="dek" style="margin-bottom:14px">Our playlist on Spotify. 100 songs.</p>
      <iframe src="https://open.spotify.com/embed/playlist/21sRomHSpO3g29gHMU2M6K?utm_source=generator&amp;theme=0" title="CDF Artist Spotlight playlist on Spotify" width="100%" height="352" style="border:0;border-radius:0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>
      <a href="https://open.spotify.com/playlist/21sRomHSpO3g29gHMU2M6K" class="lk" style="font-weight:600;display:inline-block;margin-top:12px" target="_blank" rel="noopener">Follow on Spotify</a>
      <a href="/submit#playlist" class="lk" style="font-weight:600;display:inline-block;margin:12px 0 0 20px">Submit a song</a>
    </div>
''' + main[p1:]
home_css += ''

# Sessions row: newest artists, mixed
r0 = main.index('<div class="sessions">'); r1 = main.index('<div class="alsonew-row">')
ROW = [('the-last-revel', 'the-last-revel.webp', 'The Last Revel', 'Bluegrass and indie, live', '12%'),
       ('river-shook', 'river-shook.webp', 'River Shook', 'Formerly of Sarah Shook and the Disarmers', '24%'),
       ('simon-cropp', 'simon-cropp.webp', 'Simon Cropp', 'Highway songs, with Marques Morel on harp', '16%'),
       ('little-victory', 'little-victory-2.webp', 'Little Victory', 'Husband and wife duo', '18%')]
cards = ''.join(f'''
    <a href="/{sl}" class="tile">
      <div class="pic"><img src="/{img}" alt="{nm} performing live at CDF Music Group" loading="lazy" width="900" height="1600" style="object-position:center {fo}"></div>
      <h3 class="hd">{nm}</h3>
      <p class="dek">{dk}</p>
    </a>''' for sl, img, nm, dk, fo in ROW)
main = main[:r0] + '<div class="sessions">' + cards + '\n  </div>\n  ' + main[r1:]
a0 = main.index('<div class="alsonew-row">'); a1 = main.index('</div>', main.index('little-victory" class="tile"', a0)) + 6
# More sessions: a swipe strip of YouTube thumbnails, newest first, skipping the four shown above
import io, contextlib, html as _h
with contextlib.redirect_stdout(io.StringIO()):
    import build_sessions as _bs
from dates import YT_DATES
_shown = {r[0] for r in ROW}
_strip = []
for _n, _c in enumerate(_bs.cards):
    if _c['href'] in _shown:
        continue
    _pg = open(f"{OUT}/{_c['href']}.html").read()
    _ids = re.findall(r'youtube(?:-nocookie)?\.com/embed/([A-Za-z0-9_-]{11})', _pg)
    if not _ids:
        continue
    _dated = sorted((YT_DATES[v] for v in _ids if v in YT_DATES), reverse=True)
    _lead = _ids[0]
    _q = 'maxresdefault'
    _strip.append((_dated[0] if _dated else '', -_n, _c['href'], _c['name'], _c['genre'].replace(' / ', ' and '), _lead, _q))
_strip.sort(reverse=True)
_tiles = ''.join(f"""
      <a href="/{sl}" class="tile">
        <div class="pic"><img src="https://i.ytimg.com/vi/{vid}/{q}.jpg" alt="{_h.escape(nm)} at CDF Music Group" loading="lazy" width="480" height="270"{_bs.YT_FALLBACK}></div>
        <h3 class="hd">{_h.escape(nm)}</h3>
        <p class="dek">{_h.escape(gn)}</p>
      </a>""" for _d, _o, sl, nm, gn, vid, q in _strip)
main = main[:a0] + f"""<div class="strip">
    <div class="strip-head">
      <h3 class="t" id="more-sessions">More sessions</h3>
      <div class="strip-nav">
        <button type="button" class="strip-btn" data-dir="-1" aria-label="Previous sessions"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
        <button type="button" class="strip-btn" data-dir="1" aria-label="Next sessions"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
      </div>
    </div>
    <div class="strip-track" tabindex="0" role="region" aria-labelledby="more-sessions">{_tiles}
      <a href="/sessions" class="tile strip-all"><div class="pic"><span>Every session</span></div></a>
    </div>
  </div>""" + main[a1:]
STRIP_JS = """<script>
(function(){var t=document.querySelector('.strip-track');if(!t)return;
document.querySelectorAll('.strip-btn').forEach(function(b){b.addEventListener('click',function(){
var c=t.querySelector('a');var w=c?c.getBoundingClientRect().width+parseFloat(getComputedStyle(t).columnGap||0):t.clientWidth;
t.scrollBy({left:w*(+b.dataset.dir)*2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});});
function upd(){var bs=document.querySelectorAll('.strip-btn');bs[0].disabled=t.scrollLeft<4;bs[1].disabled=t.scrollLeft+t.clientWidth>=t.scrollWidth-4;}
t.addEventListener('scroll',upd,{passive:true});upd();})();
</script>
"""
home_css += """
.strip{margin-top:40px;border-top:1px solid var(--ink);padding-top:14px}
.strip-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}
.strip .t{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:24px;line-height:1;margin:0}
.strip-nav{display:flex;gap:8px}
.strip-btn{display:grid;place-items:center;width:40px;height:40px;border:1px solid var(--ink);background:transparent;color:var(--ink);cursor:pointer;border-radius:0;transition:background-color .2s ease,color .2s ease,opacity .2s ease}
.strip-btn:hover{background:var(--ink);color:var(--paper)}
.strip-btn:focus-visible{outline:2px solid var(--blue);outline-offset:2px;transition:none}
.strip-btn:disabled{cursor:default;background:transparent;color:var(--ink-3);border-color:var(--rule)}
.strip-track{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 3 * var(--gap)) / 3.4);gap:var(--gap);overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-left:0;overscroll-behavior-x:contain;scrollbar-width:none;padding-bottom:4px}
.strip-track::-webkit-scrollbar{display:none}
.strip-track:focus-visible{outline:2px solid var(--blue);outline-offset:4px}
.strip-track a{display:block;min-width:0;scroll-snap-align:start}
.strip-track .pic{aspect-ratio:16 / 9;overflow:hidden;background:var(--studio)}
.strip-track img{width:100%;height:100%;object-fit:cover;display:block}
.strip-track .hd{font-size:22px;margin-top:10px}
.strip-track .dek{font-size:15px;margin-top:2px}
.strip-all .pic{display:grid;place-items:center;background:var(--ink);color:var(--paper)}
.strip-all span{font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:28px;line-height:1}
@media (max-width:760px){
  .strip-nav{display:none}
  .strip-track{grid-auto-columns:78%;gap:14px}
  .strip-track .hd{font-size:20px}
}
"""
# News: the roundup link now has a page
# newest episode at the top of Listen, keep three
e0 = main.index('<a href="https://open.spotify.com/episode/1RTt27eTgQZ0rg8yhaSeDC"')
play = main[main.index('<span class="ep-play"', e0):main.index('</span>', main.index('</svg>', e0)) + 7]
new_ep = ('<a href="https://open.spotify.com/episode/4gK3BNvnzERDexYOCavobN" class="ep" target="_blank" rel="noopener">\n          ' + play +
          '\n          <span style="min-width:0"><span class="ep-title">How one video changed everything</span><span class="ep-sub">Jam w/ Jason with Cloē Hubbard</span></span>\n          <span class="ep-date">Dec 11</span>\n        </a>\n        ')
main = main[:e0] + new_ep + main[e0:]
j0 = main.index('<a href="https://open.spotify.com/episode/0jbeHd1Hd02Lz7KJEDsdIm"')
j1 = main.index('</a>', j0) + 4
main = main[:j0] + main[j1:]
main = main.replace('<!-- <a href="news" class="lk more">The full roundup</a> : turn on once a news page exists -->',
                    '<a href="/news" class="lk more">All news</a>')
# Rhythm down the page: Sessions and Listen sit on Studio Black bands, the Apply band on warm paper
_s0 = main.index('<section class="sec" aria-labelledby="sessions-title">')
_s1 = main.index('</section>', main.index('<div class="strip">', _s0)) + len('</section>')
_after = main[_s1:]
assert _after.lstrip().startswith('</div>')
_after = _after.lstrip()[len('</div>'):]
main = main[:_s0] + '</div>\n<section class="sec tone" aria-labelledby="sessions-title"><div class="wrap">' + main[_s0 + len('<section class="sec" aria-labelledby="sessions-title">'):_s1 - len('</section>')] + '</div></section>\n' + _after
_l0 = main.index('<section class="sec" aria-labelledby="listen-title">')
_l1 = main.index('</section>', _l0) + len('</section>')
_tail = main[_l1:]
if _tail.lstrip().startswith('<footer>'):  # the template's own footer; the shared one replaces it
    _tail = _tail[_tail.index('</footer>') + len('</footer>'):]
assert _tail.lstrip().startswith('</div>')
_tail = _tail.lstrip()[len('</div>'):]
main = main[:_l0] + '</div>\n<section class="sec tone" aria-labelledby="listen-title"><div class="wrap">' + main[_l0 + len('<section class="sec" aria-labelledby="listen-title">'):_l1 - len('</section>')] + '</div></section>\n' + _tail
home_css += """
/* Latest: a section title, pictures on the side stories, labels above headlines */
.front-head{grid-column:1 / -1;display:flex;justify-content:space-between;align-items:baseline;gap:16px;border-bottom:1px solid var(--ink);padding-bottom:12px;margin-bottom:-8px}
.front-head .hd{font-size:38px;margin:0}
.front-head .lk{font-weight:600}
.front .kicker{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:14px;font-weight:600;color:var(--ink)}
.front .kicker::before{content:"";width:14px;height:3px;background:var(--blue);flex:none}
.lead .kicker{margin-top:18px}
.lead .hd{margin-top:0}
.side-item{display:grid !important;grid-template-columns:104px minmax(0,1fr);gap:16px;align-items:start}
.side-pic{aspect-ratio:4 / 5;overflow:hidden;background:var(--studio)}
.side-pic img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .5s var(--ease-smooth-out)}
.side .hd{font-size:26px}
.side .dek{font-size:15px;margin-top:6px}
.lead-pic img{transition:transform .6s var(--ease-smooth-out)}
.lead:hover .lead-pic img,.side-item:hover .side-pic img{transform:scale(1.04)}
.lead:hover .hd,.side-item:hover .hd{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px;text-decoration-color:var(--blue)}
@media (max-width:760px){
  .front-head .hd{font-size:32px}
  .side-item{grid-template-columns:96px minmax(0,1fr)}
  .side .hd{font-size:24px}
}
@media (min-width:1101px){.lead{grid-column:1 / span 5}.side{grid-column:6 / span 4}.rail{grid-column:10 / span 3}}
.front{border-bottom:0}
.sec{border-bottom:0}
.gear-card .kicker{display:flex;align-items:center;gap:8px;color:var(--ink)}
.gear-card .kicker::before{content:"";width:14px;height:3px;background:var(--blue);flex:none}
/* Warm stone bands give the page rhythm without going black */
.sec.tone{background:var(--paper-2);border-bottom:0;padding:56px 0}
.tone .partners{background:var(--paper)}
.tone .sessions a:hover .hd,.tone .strip-track a:hover .hd{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px;text-decoration-color:var(--blue)}
.sessions img,.strip-track img{transition:transform .5s var(--ease-smooth-out)}
.sessions a:hover img,.strip-track a:hover img{transform:scale(1.04)}
/* Apply: a framed box on paper, not a filled band */
.apply{background:var(--paper);color:var(--ink)}
.apply .wrap{display:block;padding-top:56px;padding-bottom:56px}
.apply-box{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:24px;align-items:end;border:2px solid var(--ink);padding:48px 44px}
.apply .hd{color:var(--ink)}
.apply-body p{color:var(--ink-2)}
.apply .btn{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.apply .btn:hover{background:#2A2622}
@media (max-width:900px){.apply .wrap{padding-top:40px;padding-bottom:40px}.apply-box{padding:32px 22px}}
@media (prefers-reduced-motion:reduce){.side-pic img,.lead-pic img,.sessions img,.strip-track img{transition:none}.lead:hover .lead-pic img,.side-item:hover .side-pic img,.sessions a:hover img,.strip-track a:hover img{transform:none}}
"""
# root relative links and images so the page works at any path
main = re.sub(r'href="(?!https?:|mailto:|#|/)([a-z0-9-]+)"', r'href="/\1"', main)
main = re.sub(r'src="(?!https?:|/)([^"]+)"', r'src="/\1"', main)
main = main.replace('href="#subscribe"', 'href="/#subscribe"')
# the home page has its own apply band inside main already
home = chrome.head(meta, home_css, '<link rel="preconnect" href="https://i.ytimg.com">\n') + chrome.header('') + '\n<main>\n' + main + '\n</main>\n' + chrome.footer() + STRIP_JS + chrome.SCRIPTS
# the home page already has a footer inside main from the earlier build: remove the inner one
if home.count('<footer>') > 1:
    a = home.index('<footer>')
    b = home.index('</footer>', a) + len('</footer>')
    home = home[:a] + home[b:]
home = home.replace('alt="Simon Cropp performing live at CDF Music Group"', 'alt="Simon Cropp and Marques Morel performing live at CDF Music Group"')
open(f'{OUT}/index.html', 'w').write(home)
print('built index')

# ----------------------------------------------------------------- NEWS
nb = open(SRC + '/news_helpers.py').read()
news_css = nb[nb.index("css='''") + 7:nb.index("'''", nb.index("css='''") + 7)]
ns = {}
helpers = nb[nb.index('def entry('):nb.index("needs_items=")]
exec(helpers, ns)
entry, weekly, month = ns['entry'], ns['weekly'], ns['month']
import os
from collections import OrderedDict
R = ROOT
def pic_for(slug):
    return (f'{slug}.webp', '') if os.path.exists(f'{R}/{slug}.webp') else None
E = [  # (month, year, day, kind, tag, title, dek, link, linktext)
 ('December', '2026', 'Dec 11', 'cdf', 'Podcast', 'Cloē Hubbard&#8217;s episode is out on Jam w/ Jason', 'How one video changed everything for an independent artist, now on Spotify and every podcast app.', 'podcast', 'Listen to the episode'),
 ('December', '2026', 'Dec 6', 'cdf', 'Interview', 'River Shook on why touring is in crisis', 'Too many artists, worn out fans, streaming, and small venues struggling as people drink less. River&#8217;s answer is the live show.', 'river-shook', 'Watch the interview'),
 ('November', '2026', 'Nov 26', 'cdf', 'Interview', 'Cloē Hubbard on how one video changed everything', 'From 1,500 followers to 14 million views, a flight to Argentina, and proving she is human.', 'cloe-hubbard', 'Watch the interview'),
 ('November', '2026', 'Nov 17', 'cdf', 'Session', 'Alborn play a rare stripped down Devil&#8217;s Dance', 'Pulled back from the full arrangement to just the bones of the song.', 'alborn', 'Watch the session'),
 ('November', '2026', 'Nov 12', 'cdf', 'Interview', 'Little Victory on a song a month and a band built around real life', 'Erica and Vince on day jobs, kids, and recording out of their attic studio.', 'little-victory', 'Watch the interview'),
 ('November', '2026', 'Nov 4', 'cdf', 'Session', 'Little Victory take Beg For Love all the way down', 'Just the two of them and the song.', 'little-victory', 'Watch the session'),
 ('October', '2026', 'Oct 28', 'cdf', 'Interview', 'Simon Cropp on highway songs and road stories', 'With Marques Morel on harp, and some of the best road stories we&#8217;ve had in the studio.', 'simon-cropp', 'Watch the interview'),
 ('October', '2026', 'Oct 22', 'cdf', 'Session', 'Simon Cropp brings the unreleased Tollbooth Operator #3', 'Marques Morel sits in on harp. Two players locking in.', 'simon-cropp', 'Watch the session'),
 ('October', '2026', 'Oct 14', 'winners'),
 ('October', '2026', 'Oct 13', 'cdf', 'Interview', 'Why River Shook blew up the band to start over', 'A decade fronting the Disarmers, a label deal that fell apart, and going solo on purpose.', 'river-shook', 'Watch the interview'),
 ('October', '2026', 'Oct 8', 'cdf', 'Interview', 'River Glen on the New Orleans gamble and the state of music', 'A life built entirely on music, with Megan Elizabeth.', 'river-glen', 'Watch the interview'),
 ('October', '2026', 'Oct 7', 'finalfive'),
 ('September', '2026', 'Sep 30', 'cdf', 'Contest', 'Contest entries are closed', 'Thank you to everyone who posted a song. Finalists go up October 7.', None, None),
 ('September', '2026', 'Sep 30', 'cdf', 'Session', 'River Glen and Megan play The Bitter Truth as a two piece', 'Full energy and harmonies that lock right in.', 'river-glen', 'Watch the session'),
 ('September', '2026', 'Sep 14', 'cdf', 'Session', 'The Last Revel play Tall Grass', 'Falling in love and building a life while the world seems to come apart.', 'the-last-revel', 'Watch the session'),
 ('September', '2026', 'Sep 1', 'cdf', 'Contest', 'One song. Two winners. The CDF Independent Artist Contest is open.', 'Post one original song performed live, tag CDF, and you could win. Entries run all of September.', 'contest', 'Contest details'),
 ('August', '2026', 'Aug 25', 'cdf', 'Session', 'Strange News are back with Vinegar Hound', 'All riffs and weight, with energy that barely fits in the room.', 'strange-news', 'Watch the session'),
 ('August', '2026', 'Aug 20', 'cdf', 'Session', 'River Glen plays Autumn Leaves stripped down', 'Just him and the dynamics that make his playing so much fun to watch.', 'river-glen', 'See River Glen&#8217;s sessions'),
 ('August', '2026', 'Aug 13', 'cdf', 'Interview', 'The Last Revel on the Ryman, the Opry, and the road back', 'Recorded the day of their show opening for JJ Grey.', 'the-last-revel', 'Watch the interview'),
 ('July', '2026', 'Jul 30', 'cdf', 'Session', 'The Last Revel play Dovetail Cabin', 'Full harmonies and a wall of strings that fills every inch of the room.', 'the-last-revel', 'Watch the session'),
 ('July', '2026', 'Jul 29', 'cdf', 'Session', 'River Glen builds We Are Here live on a loop pedal', 'One player, one pedal, the whole song built in front of you.', 'river-glen', 'Watch the session'),
 ('July', '2026', 'Jul 22', 'cdf', 'On location', 'Jelly Roll&#8217;s 36 Hour Band, the day before Kauffman Stadium', 'Four stadium players in a Kansas City bar, the day before the show.', '36-hour-band', 'Watch the interview'),
 ('July', '2026', 'Jul 9', 'cdf', 'Session', 'River Glen plays Neighbors to Nature', 'The first loop artist to come through CDF.', 'river-glen', 'See River Glen&#8217;s sessions'),
 ('June', '2026', 'Jun 24', 'cdf', 'Session', 'Strange News bring the heavy with Death Rides The Winds of September', 'CDF&#8217;s first full band session.', 'strange-news', 'Watch the session'),
 ('June', '2026', 'Jun 18', 'cdf', 'Session', 'Rachel Neal stops the room with the unreleased Seventeen', 'Some performances you just don&#8217;t see coming.', 'rachel-neal', 'See Rachel Neal&#8217;s session'),
 ('June', '2026', 'Jun 16', 'cdf', 'Interview', 'Justin Terry rolls in with a motorhome and a story worth hearing', 'A gig that night, a Bernadoodle along for the ride, and the road that got him here.', 'justin-terry', 'Watch the interview'),
 ('June', '2026', 'Jun 11', 'cdf', 'Session', 'Sophie Coyote plays Lullaby at the first CDF warehouse session', 'An unreleased song nobody had heard before.', 'sophie-coyote', 'See Sophie Coyote&#8217;s sessions'),
 ('June', '2026', 'Jun 4', 'cdf', 'Session', 'Justin Terry brings the unreleased It&#8217;s Been A Year', 'A slow burn country song the room felt right away.', 'justin-terry', 'Watch the session'),
 ('May', '2026', 'May 28', 'cdf', 'Interview', 'Rachel Neal sits down with Jason', 'The Jam w/ Jason conversation with the Wisconsin country and Americana songwriter.', 'rachel-neal', 'Watch the interview'),
 ('March', '2026', 'Mar 21', 'cdf', 'Session', 'Eli Parker plays Microscope', 'The lyric he is proudest of, about wanting to leave a legacy.', 'eli-parker', 'See Eli Parker&#8217;s sessions'),
 ('March', '2026', 'Mar 8', 'cdf', 'Session', 'Eli Parker plays Violet Night', 'A breakup, a bar crawl and a beautiful night sky at 97 miles an hour.', 'eli-parker', 'See Eli Parker&#8217;s sessions'),
 ('March', '2026', 'Mar 5', 'cdf', 'Interview', 'Eli Parker on 90s grunge, Jeff Buckley and an honest mom', 'From a Baby Taylor at nine to Rockford&#8217;s best rooms.', 'eli-parker', 'Watch the interview'),
 ('February', '2026', 'Feb 16', 'cdf', 'Interview', 'Marques Morel on busking, boxcars and finding his sound', 'From a cabin on the Rock River to Bomb Shelter in Nashville.', 'marques-morel', 'Watch the interview'),
]
# Entries added through the inbox (data/news.json), then everything newest first
import json as _json, datetime as _dt
ART_PIC = {}  # artist news: (link, day) -> artist page slug, for the photo
MORE = {}  # optional second link: (link, day) -> [(link2, linktext2)]
_nf = os.path.join(BUILD, 'data', 'news.json')
if os.path.exists(_nf):
    for _n in _json.load(open(_nf)):
        _d = _dt.date.fromisoformat(_n['date'][:10])
        _e = lambda t: html.escape(t, quote=False).replace("'", '&#8217;')
        E.append((_d.strftime('%B'), str(_d.year), f"{_d.strftime('%b')} {_d.day}", _n.get('kind', 'cdf'), _n.get('tag', 'Session'),
                  _e(_n['title']), _e(_n.get('dek', '')), _n.get('link'), _e(_n.get('linktext', 'Watch the session'))))
        if _n.get('artist'):
            ART_PIC[(_n.get('link'), f"{_d.strftime('%b')} {_d.day}")] = _n['artist']
        if _n.get('link2'):
            MORE[(_n.get('link'), f"{_d.strftime('%b')} {_d.day}")] = [(_n['link2'], _e(_n.get('linktext2', 'More')))]
_wf = os.path.join(BUILD, 'data', 'weekly.json')
if os.path.exists(_wf):
    for _w in _json.load(open(_wf)):
        _d = _dt.date.fromisoformat(_w['date'][:10])
        _e = lambda t: html.escape(t, quote=False).replace("'", '&#8217;')
        E.append((_d.strftime('%B'), str(_d.year), f"{_d.strftime('%b')} {_d.day}", 'weekly',
                  [(_e(x['title']), _e(x['source']), x['url']) for x in _w['links']]))
def _when(e):
    return _dt.datetime.strptime(f"{e[2]} {e[1]}", '%b %d %Y')
E = sorted(E, key=_when, reverse=True)
months = OrderedDict()
for e in E:
    key = (e[0], e[1]); months.setdefault(key, '')
    if e[3] == 'weekly':
        months[key] += weekly(e[2], e[4])
    elif e[3] == 'winners':
        months[key] += entry('cdf','Oct 14','2026','Contest','Meet the winners: Trevor Vaughan and Trey Lindsley','Trevor took the CDF Pick with &#8220;What Kind of Man.&#8221; Trey, aka TREYL, won the public vote with &#8220;Firefly.&#8221;','winners','Meet the winners',[('trevorvaughan-sm.jpg','Trevor Vaughan'),('treylindsley-sm.jpg','Trey Lindsley')])
    elif e[3] == 'finalfive':
        months[key] += entry('cdf','Oct 7','2026','Contest','The Final Five were named. Voting closed October 13.','Trevor Vaughan, Trey Lindsley, Little Victory, Claire McCarty and Matt Batchelor. Trevor took the CDF Pick and Trey won the public vote.','winners#final-five','See the finalists')
    else:
        _, _, day, kind, tag, title, dek, link, lt = e
        pic = None
        PH = ROOT
        OVERRIDE = {('little-victory', 'Nov 4'): ('little-victory-2.webp', 'Erica of Little Victory'),
                    ('the-last-revel', 'Sep 14'): ('the-last-revel-2.webp', 'The Last Revel on banjo'),
                    ('little-victory', 'Nov 12'): ('little-victory.webp', 'Vince of Little Victory')}
        ext = bool(link and link.startswith('http'))
        _ap = ART_PIC.get((link, day))
        if (link, day) in OVERRIDE:
            pic = OVERRIDE[(link, day)]
        elif _ap and os.path.exists(f'{PH}/{_ap}.webp'):
            _pg = open(f'{PH}/{_ap}.html').read() if os.path.exists(f'{PH}/{_ap}.html') else ''
            _m = re.search(r'<h1[^>]*>(.*?)</h1>', _pg, re.S)
            pic = (f'{_ap}.webp', html.unescape(re.sub(r'<[^>]+>', '', _m.group(1)).strip()) if _m else _ap.replace('-', ' ').title())
        elif link and os.path.exists(f'{PH}/{link}.webp'):
            nm = re.sub(r'<[^>]+>', '', title)
            pic = (f'{link}.webp', html.unescape(re.split(r'\s(?:on|play|plays|take|brings|bring|builds|sits|rolls|stops|are)\s', nm)[0]))
        elif link and os.path.exists(f'{R}/{link}.webp'):
            nm = re.sub(r'<[^>]+>', '', title)
            pic = (f'{link}.webp', html.unescape(re.split(r'\s(?:on|play|plays|take|brings|bring|builds|sits|rolls|stops|are)\s', nm)[0]))
        months[key] += entry(kind, day, e[1], tag, title, dek, link, lt, pic, ext=ext, more=MORE.get((link, day)))
timeline = ''.join(month(m, y, body, 0) for (m, y), body in months.items())
NEWS_FOCAL = {'cloe-hubbard': '30%', 'the-last-revel-2': '22%', 'the-last-revel': '20%', '36-hour-band': '68%', 'alborn': '30%', 'river-glen': '18%', 'simon-cropp': '18%', 'river-shook': '28%',
              'little-victory': '14%', 'little-victory-2': '22%'}
for k, v in NEWS_FOCAL.items():
    timeline = timeline.replace(f'<img src="{k}.webp"', f'<img style="object-position:center {v}" src="{k}.webp"')

_artist_btn = '\n      <button type="button" aria-pressed="false" data-f="artist">Artists</button>' if 'data-kind="artist"' in timeline else ''
news_main = f'''<div class="wrap" data-show="all" id="timeline">
  <div class="page-head">
    <h1 class="hd">News</h1>
    <p>Everything from CDF, newest first, plus the week in music.</p>
    <div class="filters" role="group" aria-label="Show">
      <button type="button" aria-pressed="true" data-f="all">All</button>
      <button type="button" aria-pressed="false" data-f="cdf">From CDF</button>
      <button type="button" aria-pressed="false" data-f="music">Music news</button>{_artist_btn}
    </div>
  </div>
  <!-- NEWS TIMELINE: newest month first. Each entry is an <article class="entry"> with data-kind="cdf" (our news) or "music" (weekly roundup). -->
{timeline}
  <div style="height:48px"></div>
</div>
'''
news_main = re.sub(r'href="(?!https?:|mailto:|#|/)([a-z0-9-]+)"', r'href="/\1"', news_main)
news_main = re.sub(r'src="(?!https?:|/)([^"]+)"', r'src="/\1"', news_main)
news_meta = '''<link rel="canonical" href="https://www.cdfmusicgroup.com/news">
<title>News | CDF Music Group</title>
<meta name="description" content="Everything from CDF Music Group in one place: new sessions, Jam w/ Jason episodes, the Independent Artist Contest, and a weekly pick of music news.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://www.cdfmusicgroup.com/news">
<meta property="og:site_name" content="CDF Music Group">
<meta property="og:title" content="News | CDF Music Group">
<meta property="og:description" content="Everything from CDF Music Group in one place: new sessions, Jam w/ Jason episodes, the Independent Artist Contest, and a weekly pick of music news.">
<meta property="og:image" content="https://www.cdfmusicgroup.com/og-share-card.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="News | CDF Music Group">
<meta name="twitter:description" content="Everything from CDF Music Group in one place: new sessions, Jam w/ Jason episodes, the Independent Artist Contest, and a weekly pick of music news.">
<meta name="twitter:image" content="https://www.cdfmusicgroup.com/og-share-card.png">'''
filt = '''
<script>
// NEWS FILTER
const tl = document.getElementById('timeline');
document.querySelectorAll('.filters button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.filters button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
  tl.dataset.show = b.dataset.f;
}));
</script>
'''
news_css = news_css.replace('.page-head{display:grid;', '.page-head.grid{display:grid;')
news_css += '''
.month-label,.entries{grid-column:1 / -1}
.month-label{display:flex;align-items:baseline;gap:12px;margin-bottom:18px}
.month-label .hd,.month-label small{position:static}
.month-label small{margin:0}
.entry{grid-template-columns:110px minmax(0,1fr) 200px}
.entry.nopic{grid-template-columns:110px minmax(0,1fr)}
@media (max-width:900px){.entry{grid-template-columns:64px minmax(0,1fr) 80px}.entry.nopic{grid-template-columns:64px minmax(0,1fr)}}

.page-head{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:20px;align-items:end}
.page-head .hd{grid-column:1 / span 7}
.page-head p{grid-column:1 / span 6;margin:0}
.filters{grid-column:8 / span 5;justify-self:end}
@media (max-width:900px){.page-head .hd,.page-head p,.filters{grid-column:1 / -1;justify-self:start}}
'''
news_css += '''
[data-show="cdf"] .entry[data-kind="artist"],[data-show="music"] .entry[data-kind="artist"],[data-show="artist"] .entry:not([data-kind="artist"]){display:none}
[data-show="artist"] .month:not(:has(.entry[data-kind="artist"])),[data-show="artist"] .needs{display:none}
'''
_np = chrome.page(news_meta, news_main, active='news', css=news_css, extra_scripts=filt).replace('src="/simon-cropp.webp" alt="Simon Cropp"', 'src="/simon-cropp.webp" alt="Simon Cropp and Marques Morel"')
open(f'{OUT}/news.html', 'w').write(_np)
print('built news')
