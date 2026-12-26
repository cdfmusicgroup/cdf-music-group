import re
home=open('/home/claude/home/index.html').read()
head_end=home.index('</style>\n</head>')
head=home[:head_end]
# page meta
head=head.replace('<link rel="canonical" href="https://www.cdfmusicgroup.com/">','<link rel="canonical" href="https://www.cdfmusicgroup.com/news">')
head=re.sub(r'<title>.*?</title>','<title>News | CDF Music Group</title>',head)
desc='Everything from CDF Music Group in one place: new sessions, Jam w/ Jason episodes, the Independent Artist Contest, and a weekly pick of music news.'
head=re.sub(r'(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*',lambda m:m.group(1)+desc,head)
head=head.replace('content="https://www.cdfmusicgroup.com/">','content="https://www.cdfmusicgroup.com/news">')
head=re.sub(r'(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*',lambda m:m.group(1)+'News | CDF Music Group',head)
head=re.sub(r'<script type="application/ld\+json">.*?</script>\n','',head,flags=re.S)
head=head.replace('<link rel="preconnect" href="https://i.ytimg.com">\n','')

css='''
/* news page */
.nav-on{box-shadow:inset 0 -2px 0 var(--blue)}
.page-head{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:20px;padding:40px 0 28px;border-bottom:1px solid var(--ink);align-items:end}
.page-head .hd{grid-column:1 / span 7;font-size:clamp(56px,8vw,104px);line-height:.86}
.page-head p{grid-column:1 / span 6;margin:0;color:var(--ink-2);font-size:18px}
.filters{grid-column:8 / span 5;justify-self:end;align-self:end;display:flex;gap:8px;flex-wrap:wrap}
.filters button{font:inherit;font-weight:600;font-size:15px;padding:9px 14px;border:1px solid var(--ink);background:transparent;color:var(--ink);cursor:pointer;transition:background-color .2s ease,color .2s ease}
.filters button:hover{background:var(--paper-2)}
.filters button[aria-pressed="true"]{background:var(--ink);color:var(--paper);box-shadow:inset 0 -3px 0 var(--blue)}
.month{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);border-bottom:1px solid var(--rule);padding:32px 0}
.month-label{grid-column:1 / span 3;min-width:0}
.month-label .hd{font-size:34px;position:sticky;top:20px}
.month-label small{display:block;font-size:14px;color:var(--ink-2);margin-top:6px;position:sticky;top:60px}
.entries{grid-column:4 / span 9;min-width:0}
.entry{display:grid;grid-template-columns:96px minmax(0,1fr) 150px;column-gap:24px;padding:20px 0;border-top:1px solid var(--rule)}
.entry:first-child{border-top:none;padding-top:0}
.entry.nopic{grid-template-columns:96px minmax(0,1fr)}
.when{font-size:15px;font-weight:600;line-height:1.3;padding-top:4px}
.when span{display:block;font-weight:400;color:var(--ink-2);font-size:14px}
.body{min-width:0}
.body .hd{font-size:30px;margin:0}
.body .dek{margin-top:8px}
.when .tag{display:inline-block;margin-top:10px;font-size:13px;font-weight:600;color:var(--ink-2);line-height:1.25}
.when .tag.cdf{color:var(--ink);box-shadow:inset 0 -2px 0 var(--blue)}
.go{display:inline-block;margin-top:10px;font-weight:600;font-size:15px}
.go+.go{margin-left:20px}
.thumb{aspect-ratio:4 / 5;background:var(--studio);overflow:hidden;align-self:start}
.thumb img{width:100%;height:100%;object-fit:cover;object-position:center top}
.thumb.pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px;background:transparent;aspect-ratio:auto}
.thumb.pair img{aspect-ratio:4 / 5}
.weekly{background:var(--paper-2);padding:18px 20px}
.weekly .hd{margin:0}
.weekly ul{list-style:none;margin:10px 0 0;padding:0}
.weekly li{padding:9px 0;border-top:1px solid var(--rule);line-height:1.35;font-size:16px}
.weekly li a{font-weight:500}
.weekly li span{display:block;font-size:14px;color:var(--ink-2)}
.confirm{display:table;margin-top:10px;font-size:13px;font-weight:600;color:var(--ink);background:var(--paper-2);padding:1px 6px}
.needs{background:var(--paper-2);margin:32px 0 0;padding:28px 24px}
.needs .hd{font-size:30px}
.needs p{color:var(--ink-2);margin:8px 0 18px;max-width:640px}
.needs-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px}
.needs-grid a{display:block;min-width:0}
.needs-grid .thumb{aspect-ratio:1 / 1}
.needs-grid strong{display:block;font-weight:600;font-size:15px;margin-top:8px;line-height:1.25}
.needs-grid span{font-size:14px;color:var(--ink-2)}
[data-show="cdf"] .entry[data-kind="music"],[data-show="music"] .entry[data-kind="cdf"]{display:none}
[data-show="cdf"] .month:not(:has(.entry[data-kind="cdf"])),[data-show="music"] .month:not(:has(.entry[data-kind="music"])){display:none}
[data-show="music"] .needs{display:none}
@media (max-width:900px){
  .page-head{padding-top:24px}
  .page-head .hd,.page-head p,.filters{grid-column:1 / -1;justify-self:start}
  .month-label,.entries{grid-column:1 / -1}
  .month-label .hd,.month-label small{position:static}
  .month-label{margin-bottom:14px}
  .entry{grid-template-columns:64px minmax(0,1fr) 80px;column-gap:14px}
  .entry.nopic{grid-template-columns:64px minmax(0,1fr)}
  .thumb.pair{grid-template-columns:minmax(0,1fr)}
  .body .hd{font-size:24px}
  .needs-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .needs{padding:22px 16px}
}
'''
header_start=home.index('<div class="wrap">\n<header class="bar">')
main_start=home.index('<main>')
header=home[header_start:main_start]
header=header.replace('<a href="#news" class="lk">News</a>','<a href="news" class="lk nav-on" aria-current="page">News</a>')
header=header.replace('href="#gear"','href="/#gear"').replace('href="#voices"','href="/#voices"').replace('href="#playlist"','href="/#playlist"').replace('href="#subscribe"','href="/#subscribe"')
header=header.replace('<li><a href="#news">News</a></li>','<li><a href="news">News</a></li>')
fstart=home.index('<footer>'); fend=home.index('</footer>')+len('</footer>')
footer=home[fstart:fend].replace('href="#news"','href="news"').replace('href="#gear"','href="/#gear"').replace('href="#voices"','href="/#voices"')
scripts=home[home.index('<script>\n// MOBILE MENU'):]

def entry(kind,when,sub,tag,title,dek,link=None,linktext=None,pic=None,confirm=False,ext=False,more=None):
    cls='entry' if pic else 'entry nopic'
    t=f'<span class="tag{" cdf" if kind=="cdf" else ""}">{tag}</span>'
    c='<span class="confirm">Date to confirm</span>' if confirm else ''
    tgt=' target="_blank" rel="noopener"' if ext else ''
    go=f'<a href="{link}" class="go lk"{tgt}>{linktext}</a>' if link else ''
    for h,lt2 in (more or []):
        go+=f'<a href="{h}" class="go lk"'+(' target="_blank" rel="noopener"' if h.startswith('http') else '')+f'>{lt2}</a>'
    p=f'<div class="thumb{" pair" if isinstance(pic,list) else ""}">'+(''.join(f'<img src="{x}" alt="{a}" loading="lazy">' for x,a in pic) if isinstance(pic,list) else f'<img src="{pic[0]}" alt="{pic[1]}" loading="lazy">')+'</div>' if pic else ''
    return f'''      <article class="{cls}" data-kind="{kind}">
        <div class="when">{when}<span>{sub}</span>{t}</div>
        <div class="body">
          <h3 class="hd">{title}</h3>
          <p class="dek">{dek}</p>
          {go}{c}
        </div>
        {p}
      </article>
'''
def weekly(when,items):
    lis=''.join(f'<li><a href="{u}" target="_blank" rel="noopener" class="lk">{h}</a><span>{s}</span></li>' for h,s,u in items)
    return f'''      <article class="entry nopic" data-kind="music">
        <div class="when">{when}<span>2026</span><span class="tag">Music news</span></div>
        <div class="body weekly">
          <h3 class="hd" style="font-size:26px">This week in music</h3>
          <ul>{lis}</ul>
        </div>
      </article>
'''
def month(name,year,body,count):
    return f'''  <section class="month" aria-label="{name} {year}">
    <div class="month-label"><h2 class="hd">{name}</h2><small>{year}</small></div>
    <div class="entries">
{body}    </div>
  </section>
'''
dec=weekly('Dec 21',[
 ('250 artists back a cap on ticket resale prices in Massachusetts','Hypebot','https://www.hypebot.com/kahan-eilish-roam-250-artists-back-ma-ticket-reform/'),
 ('Grants for small venues top $1.1 million for the first time','Hypebot','https://www.hypebot.com/live-music-society-2026-small-venue-grants-top-1-1-million/'),
 ('Ian Noe&#8217;s Canyon Falls Trailer Band named album of the year','Saving Country Music','https://savingcountrymusic.com/the-saving-country-music-2026-album-of-the-year/'),
 ('Charley Crockett heads to Montana with new music due in 2027','Saving Country Music','https://savingcountrymusic.com/charley-crockett-confirms-new-album-move-to-montana-divorce/')])
octo=entry('cdf','Oct 14','2026','Contest','Meet the winners: Trevor Vaughan and Trey Lindsley','Trevor took the CDF Pick with &#8220;What Kind of Man.&#8221; Trey, aka TREYL, won the public vote with &#8220;Firefly.&#8221;','winners','Meet the winners',[('trevorvaughan-sm.jpg','Trevor Vaughan'),('treylindsley-sm.jpg','Trey Lindsley')],confirm=True) \
 + entry('cdf','Oct 14','2026','Jam w/ Jason','Why River Shook blew up the band to start over','A decade with the Disarmers, a label deal that fell apart, and going solo on purpose.','river-shook','Listen and watch') \
 + entry('cdf','Oct 7','2026','Contest','The Final Five were named. Voting closed October 13.','Trevor Vaughan, Trey Lindsley, Little Victory, Claire McCarty and Matt Batchelor. Trevor took the CDF Pick and Trey won the public vote.','winners','See the finalists')
sep=entry('cdf','Sep 30','2026','Contest','Contest entries are closed','Thank you to everyone who posted a song. Finalists go up October 7.') \
 + entry('cdf','Sep 1','2026','Contest','One song. Two winners. The CDF Independent Artist Contest is open.','Post one original song performed live, tag CDF, and you could win. Entries run all of September.','contest','Contest details')
aug=entry('cdf','Aug 24','2026','Jam w/ Jason','The Last Revel on the Ryman, the Opry, and the road back','Burnout split the band. A phone call brought them home.','the-last-revel','Listen and watch')
jul=entry('cdf','Jul 29','2026','On location','Jelly Roll&#8217;s 36 Hour Band, the day before Kauffman Stadium','We sat down with the band at Nighthawk in Kansas City.','36-hour-band','Listen and watch')

needs_items=[('ivy-ford','ivy-ford.webp','Ivy Ford'),('rachel-neal','rachel-neal.webp','Rachel Neal'),('sophie-coyote','sophie-coyote.webp','Sophie Coyote'),('haley-bundy','haley-bundy.webp','Haley Bundy'),('marques-morel','marques-morel.webp','Marques Morel'),('the-lone-canary','the-lone-canary.webp','The Lone Canary')]
needs=''.join(f'<a href="{s}" class="tile"><div class="thumb"><img src="{img}" alt="{n}" loading="lazy"></div><strong>{n}</strong></a>' for s,img,n in needs_items)

main=f'''<main>
<div class="wrap" data-show="all" id="timeline">
  <div class="page-head">
    <h1 class="hd">News</h1>
    <p>Everything from CDF, newest first, plus the week in music.</p>
    <div class="filters" role="group" aria-label="Show">
      <button type="button" aria-pressed="true" data-f="all">All</button>
      <button type="button" aria-pressed="false" data-f="cdf">From CDF</button>
      <button type="button" aria-pressed="false" data-f="music">Music news</button>
    </div>
  </div>
{month("December","2026",dec,1)}{month("October","2026",octo,3)}{month("September","2026",sep,2)}{month("August","2026",aug,1)}{month("July","2026",jul,1)}
  <aside class="needs" aria-label="Mockup note">
    <h2 class="hd">Mockup note: sessions waiting for a date</h2>
    <p>Every session and interview gets its own entry on the day it went live. Send me the dates and each one drops into its month above. This box does not go live.</p>
    <div class="needs-grid">{needs}</div>
    <p style="margin:16px 0 0">Plus Cloē Hubbard, The Last Revel session, River Shook, Alborn, River Glen, Simon Cropp, Little Victory, Strange News and the rest of the roster.</p>
  </aside>
  <div style="height:48px"></div>
'''
filt='''<script>
// NEWS FILTER
const tl=document.getElementById('timeline');
document.querySelectorAll('.filters button').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.filters button').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'));
  tl.dataset.show=b.dataset.f;
}));
</script>
'''
out=head+css+'</style>\n</head>\n<body>\n\n'+header+main+footer+'\n\n</div>\n</main>\n\n'+filt+scripts
open('news.html','w').write(out)
print(len(out))
