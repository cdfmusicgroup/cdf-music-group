"""Shared chrome for every CDF page: head assets, header, mobile menu, apply band, footer, scripts."""
import json, re

FONT_FACES = open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'fontfaces.txt')).read().replace('<style>', '').replace('</style>', '').strip()
_LAT = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"
for _w in (600, 800):
    FONT_FACES += f"\n@font-face{{font-family:'Barlow';font-style:normal;font-display:swap;font-weight:{_w};src:url(/barlow-latin-ext-{_w}-normal.woff2) format('woff2');unicode-range:{_EXT}}}"
    FONT_FACES += f"\n@font-face{{font-family:'Barlow';font-style:normal;font-display:swap;font-weight:{_w};src:url(/barlow-latin-{_w}-normal.woff2) format('woff2');unicode-range:{_LAT}}}"
# root-relative font urls so nested paths never break
FONT_FACES = FONT_FACES.replace('src:url(barlow', 'src:url(/barlow').replace('src:url(space', 'src:url(/space')

SHARED_CSS = r'''
/* Hallmark · editorial · custom (CDF brand, paper publication) · shared site chrome */
/* Hallmark · pre-emit critique: P4 H4 E5 S4 R4 V4 */
/* waive 54: the tracked "Music Group" line is the CDF logo lockup; story type tags sit under each story */
/* waive 24b: spacing matches the approved home page */
:root{
  --paper:#F3F0EA;--paper-2:#EAE5DC;--ink:#0A0A0A;--ink-2:#45403A;--ink-3:#77706A;--rule:#CFC8BC;--studio:#141210;--blue:#2D8FFF;
  --font-body:'Barlow',system-ui,sans-serif;--font-display:'Barlow Condensed','Barlow',sans-serif;
  --wrap:1200px;--gut:40px;--gap:28px;--accent:#2D8FFF;
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;background:var(--paper);overflow-x:clip}
body{color:var(--ink);font-family:var(--font-body);font-size:17px;line-height:1.6;-webkit-font-smoothing:antialiased}
img{display:block;max-width:100%}
a{color:var(--ink);text-decoration:none}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
a:active,button:active{opacity:.7}
button:disabled{opacity:.4;cursor:not-allowed}
.wrap{max-width:var(--wrap);margin:0 auto;padding:0 var(--gut)}
.hd{font-family:var(--font-display);font-weight:900;text-transform:uppercase;line-height:.92;margin:0;overflow-wrap:break-word;min-width:0}
.kicker{font-size:14px;font-weight:600;color:var(--ink-2)}
.dek{color:var(--ink-2);margin:10px 0 0;font-size:16px}
.lk{background-image:linear-gradient(currentColor,currentColor);background-size:0 1px;background-repeat:no-repeat;background-position:0 100%;transition:background-size .3s ease}
.lk:hover{background-size:100% 1px}
.tile{transition:opacity .25s ease}.tile:hover{opacity:.85}
.btn{display:inline-block;font:inherit;font-weight:600;padding:11px 16px;border:1px solid var(--ink);cursor:pointer;white-space:nowrap;transition:background-color .2s ease,color .2s ease}
.btn-line{background:transparent;color:var(--ink)}
.btn-line:hover{background:var(--ink);color:var(--paper)}
.btn-ink{background:var(--ink);color:var(--paper);box-shadow:inset 0 -3px 0 var(--blue)}
.btn-ink:hover{background:var(--ink-2);border-color:var(--ink-2)}
.logo{display:inline-flex;flex-direction:column;align-items:center;gap:5px;line-height:1;flex:none;color:var(--ink)}
.logo-bar{width:22px;height:3px;background:var(--blue)}
.logo-cdf{font-family:var(--font-body);font-weight:800;font-size:36px;letter-spacing:-.015em}
.logo-mg{font-family:var(--font-body);font-weight:500;font-size:9px;letter-spacing:.34em;text-transform:uppercase;margin-right:-.34em}
.bar{display:flex;align-items:center;gap:36px;padding:18px 0;border-bottom:1px solid var(--ink)}
.secs{display:flex;gap:26px;font-size:16px;font-weight:600;flex:1;min-width:0}
.secs a[aria-current="page"]{box-shadow:inset 0 -2px 0 var(--blue)}
.acts{display:flex;gap:10px;flex:none;align-items:center}
.nav-hamburger{display:none;flex-direction:column;justify-content:center;align-items:center;gap:5px;width:44px;height:44px;background:none;border:none;cursor:pointer;padding:0;position:relative;z-index:200}
.nav-hamburger span{display:block;width:24px;height:2px;background:var(--ink);transition:transform .3s ease,opacity .3s ease}
.nav-hamburger.open span:nth-child(1){transform:translateY(7px) rotate(45deg)}
.nav-hamburger.open span:nth-child(2){opacity:0}
.nav-hamburger.open span:nth-child(3){transform:translateY(-7px) rotate(-45deg)}
.nav-mobile{position:fixed;inset:0;z-index:150;background:var(--paper);padding:110px 24px 40px;display:flex;flex-direction:column;gap:28px;opacity:0;visibility:hidden;transition:opacity .25s ease,visibility .25s ease;overflow-y:auto}
.nav-mobile.open{opacity:1;visibility:visible}
.nav-mobile ul{list-style:none;margin:0;padding:0;border-top:1px solid var(--ink)}
.nav-mobile li a{display:block;padding:14px 0;border-bottom:1px solid var(--rule);font-family:var(--font-display);font-weight:900;text-transform:uppercase;font-size:34px;line-height:1}
.nav-mobile .m-acts{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
.nav-mobile .m-acts .btn{text-align:center;padding:14px 10px}
.field-label{display:block;font-size:14px;font-weight:600;margin-bottom:6px}
.field{width:100%;font:inherit;padding:12px;border:1px solid var(--ink);background:var(--paper);color:var(--ink);border-radius:0}
.sub-msg{font-size:15px;font-weight:600;margin-top:10px}
.sub-msg:empty{display:none}
.sec{padding:48px 0;border-bottom:1px solid var(--rule)}
.sec-head{display:flex;justify-content:space-between;align-items:baseline;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.sec-head .hd{font-size:38px}
.apply{background:var(--ink);color:var(--paper)}
.apply .wrap{padding-top:64px;padding-bottom:64px;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:24px;align-items:end}
.apply-head{grid-column:1 / span 7;min-width:0}
.apply-bar{display:block;width:34px;height:4px;background:var(--blue);margin-bottom:20px}
.apply .hd{font-size:clamp(44px,6vw,84px);line-height:.88;color:var(--paper)}
.apply-body{grid-column:9 / span 4;min-width:0}
.apply-body p{margin:0 0 20px;font-size:18px}
.apply .btn{background:var(--paper);color:var(--ink);border-color:var(--paper);padding:15px 26px;box-shadow:inset 0 -3px 0 var(--blue)}
.apply .btn:hover{background:var(--paper-2)}
.foot{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:var(--gap);row-gap:32px;padding:48px 0 32px;font-size:15px;color:var(--ink-2);border-top:1px solid var(--rule)}
.foot a{color:var(--ink-2)}
.foot-brand{grid-column:1 / span 3;min-width:0}
.foot-brand .logo{margin-bottom:14px}
.foot-col{grid-column:span 2;display:flex;flex-direction:column;gap:6px;min-width:0}
.foot-col .t{color:var(--ink);font-weight:600}
.foot-sub{grid-column:10 / span 3;min-width:0}
.foot-sub .row{display:flex;gap:8px}
.foot-sub .field{flex:1;min-width:0;background:transparent;padding:12px 14px}
.foot-sub .btn{padding:0 20px}
.foot-sub .apply-link{display:inline-block;margin-top:16px;font-weight:600;color:var(--ink);box-shadow:inset 0 -2px 0 var(--blue)}
.foot-base{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;border-top:1px solid var(--rule);padding:18px 0 40px;font-size:14px;color:var(--ink-2)}
.foot-base nav{display:flex;gap:18px;flex-wrap:wrap}
.foot-base a{color:var(--ink-2)}
.embed{position:relative;aspect-ratio:16 / 9;background:var(--studio);overflow:hidden}
.embed iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.page-head{padding:40px 0 28px;border-bottom:1px solid var(--ink)}
.page-head .hd{font-size:clamp(56px,8vw,104px);line-height:.86}
.page-head p{margin:16px 0 0;color:var(--ink-2);font-size:18px;max-width:640px}
@media (max-width:1100px){
  .secs{gap:20px}
  .foot-brand{grid-column:1 / span 4}
  .foot-col{grid-column:span 4}
  .foot-sub{grid-column:1 / -1}
}
@media (max-width:900px){
  :root{--gut:20px;--gap:20px}
  .bar{gap:12px;padding:14px 0}
  .secs,.acts .btn-line{display:none}
  .acts{margin-left:auto}
  .nav-hamburger{display:flex}
  .apply .wrap{padding-top:48px;padding-bottom:48px}
  .apply-head,.apply-body{grid-column:1 / -1}
  .foot-brand{grid-column:1 / -1}
  .foot-col{grid-column:span 6}
  .page-head{padding-top:24px}
}
@media (max-width:420px){
  .logo-cdf{font-size:30px}
  .acts .btn-ink{padding:9px 12px;font-size:15px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none !important}}
'''

NAV = [('Sessions', '/sessions', 'sessions'), ('News', '/news', 'news'), ('Gear', '/#gear', 'gear'),
       ('Podcast', '/podcast', 'podcast'), ('About', '/about', 'about')]


MOTION_CSS = r'''
/* Wide screens: the page grows to 1360px; laptops and phones are unchanged */
@media (min-width:1500px){:root{--wrap:1360px}}
/* Motion: transitions.dev tokens and recipes (button press, sliding filter, error shake, success check, skeleton reveal) */
:root{
  --duration-micro:80ms;--duration-quick:150ms;--duration-fast:250ms;--duration-slow:400ms;--duration-very-slow:500ms;
  --ease-smooth-out:cubic-bezier(0.22,1,0.36,1);--ease-bounce:cubic-bezier(0.34,1.36,0.64,1);
  --press-hover-in:120ms;--press-hover-out:200ms;--press-dur:80ms;--press-release:150ms;--press-scale:0.97;
  --shake-distance:6px;--shake-overshoot:4px;--error:#B3261E;
}
.btn,.filters button,.strip-btn,.follow a,.linkgrid a,.ep-play{transition:scale var(--press-release) var(--ease-smooth-out),background-color var(--press-hover-out) ease,color var(--press-hover-out) ease,border-color var(--press-hover-out) ease}
@media (hover:hover) and (pointer:fine){
  .btn:hover,.filters button:hover,.strip-btn:hover,.follow a:hover,.linkgrid a:hover,.ep-play:hover{transition-duration:var(--press-release),var(--press-hover-in),var(--press-hover-in),var(--press-hover-in)}
  .tile:hover{transition-duration:var(--press-hover-in)}
}
.btn:active,.filters button:active,.strip-btn:active,.follow a:active,.linkgrid a:active,.ep-play:active{scale:var(--press-scale);transition-duration:var(--press-dur),var(--press-hover-in),var(--press-hover-in),var(--press-hover-in)}
.btn:disabled:active,.strip-btn:disabled:active{scale:none}
.lk{transition:background-size var(--duration-fast) var(--ease-smooth-out)}
.tile{transition:opacity var(--press-hover-out) ease}
.nav-mobile{transition:opacity var(--duration-fast) var(--ease-smooth-out),visibility var(--duration-fast) linear}
.nav-hamburger span{transition:transform var(--duration-fast) var(--ease-smooth-out),opacity var(--duration-quick) ease}
.filters{position:relative}
.filters .f-pill{position:absolute;left:0;top:0;width:100px;height:0;background:var(--ink);box-shadow:inset 0 -3px 0 var(--blue);transform-origin:0 0;transform:scaleX(0);transition:transform var(--duration-fast) var(--ease-smooth-out);pointer-events:none;z-index:0}
.filters.has-pill button{position:relative;z-index:1}
.filters.has-pill button[aria-pressed="true"]{background:transparent;color:var(--paper);box-shadow:none}
.field{transition:border-color var(--duration-quick) ease-out}
.field.is-error{border-color:var(--error)}
.consent.is-error legend{color:var(--error)}
.is-shaking{animation:t-shake 280ms linear}
@keyframes t-shake{
  0%{transform:translateX(0);animation-timing-function:var(--ease-smooth-out)}
  28.57%{transform:translateX(var(--shake-distance));animation-timing-function:var(--ease-smooth-out)}
  57.14%{transform:translateX(calc(var(--shake-distance) * -1));animation-timing-function:var(--ease-smooth-out)}
  78.57%{transform:translateX(var(--shake-overshoot));animation-timing-function:var(--ease-smooth-out)}
  100%{transform:translateX(0)}
}
.t-check{display:inline-block;vertical-align:-3px;margin-right:8px;color:var(--blue);opacity:0}
.t-check svg{display:block;overflow:visible}
.t-check path{stroke-dasharray:17;stroke-dashoffset:17}
.t-check[data-state="in"]{animation:t-check-in var(--duration-very-slow) var(--ease-smooth-out) forwards,t-check-bob var(--duration-very-slow) var(--ease-bounce) forwards}
.t-check[data-state="in"] path{animation:t-check-draw var(--duration-very-slow) var(--ease-smooth-out) var(--duration-micro) forwards}
@keyframes t-check-in{from{opacity:0;transform:rotate(80deg);filter:blur(8px)}to{opacity:1;transform:rotate(0);filter:blur(0)}}
@keyframes t-check-bob{from{translate:0 12px}to{translate:0 0}}
@keyframes t-check-draw{to{stroke-dashoffset:0}}
html.js .pic img,html.js .thumb img,html.js .yt img{opacity:0;filter:blur(2px);transition:opacity var(--duration-slow) ease-in-out,filter var(--duration-slow) ease-in-out}
html.js .pic.is-loaded img,html.js .thumb.is-loaded img,html.js .yt.is-loaded img{opacity:1;filter:none}
html.js .pic:not(.is-loaded),html.js .thumb:not(.is-loaded),html.js .yt:not(.is-loaded) img{animation:t-pulse 1000ms linear infinite}
@keyframes t-pulse{0%,100%{opacity:1}50%{opacity:.55}}

/* Page to page cross fade (browsers without support just change pages) */
@view-transition{navigation:auto}
::view-transition-old(root),::view-transition-new(root){animation-duration:var(--duration-fast);animation-timing-function:var(--ease-smooth-out)}

/* Phone menu: slides in from the side, links follow in a short stagger */
.nav-mobile{opacity:1;transform:translateX(100%);transition:transform var(--duration-slow) var(--ease-smooth-out),visibility 0s linear var(--duration-slow)}
.nav-mobile.open{transform:translateX(0);transition:transform var(--duration-slow) var(--ease-smooth-out),visibility 0s linear 0s}
html.js .nav-mobile li,html.js .nav-mobile .m-acts{opacity:0;transform:translateX(24px);transition:opacity var(--duration-quick) ease,transform var(--duration-quick) ease}
html.js .nav-mobile.open li,html.js .nav-mobile.open .m-acts{opacity:1;transform:none;transition:opacity var(--duration-slow) var(--ease-smooth-out),transform var(--duration-slow) var(--ease-smooth-out)}
html.js .nav-mobile.open li:nth-child(1){transition-delay:80ms}html.js .nav-mobile.open li:nth-child(2){transition-delay:120ms}html.js .nav-mobile.open li:nth-child(3){transition-delay:160ms}
html.js .nav-mobile.open li:nth-child(4){transition-delay:200ms}html.js .nav-mobile.open li:nth-child(5){transition-delay:240ms}html.js .nav-mobile.open li:nth-child(6){transition-delay:280ms}html.js .nav-mobile.open li:nth-child(7){transition-delay:320ms}html.js .nav-mobile.open .m-acts{transition-delay:360ms}
/* Loading spinner inside buttons while a form sends */
.btn.is-loading{position:relative;color:transparent !important;pointer-events:none}
.btn.is-loading::after{content:"";position:absolute;inset:0;margin:auto;width:16px;height:16px;border-radius:50%;border:2px solid var(--spin,var(--paper));border-right-color:transparent;animation:t-spin 700ms linear infinite}
.btn-line.is-loading::after{--spin:var(--ink)}
@keyframes t-spin{to{transform:rotate(360deg)}}
/* Copy button label swap */
.copy-label{display:inline-block;transition:opacity var(--duration-quick) ease-in-out,filter var(--duration-quick) ease-in-out}
.copy-label.is-swapping{opacity:0;filter:blur(2px)}
/* Videos that load on tap */
.yt{position:absolute;inset:0;cursor:pointer;background:var(--studio)}
.yt img{width:100%;height:100%;object-fit:cover}
html:not(.js) .yt{display:none}
.yt-play{position:absolute;left:50%;top:50%;width:64px;height:46px;margin:-23px 0 0 -32px;display:grid;place-items:center;border:0;background:var(--ink);color:var(--paper);box-shadow:inset 0 -3px 0 var(--blue);cursor:pointer;transition:scale var(--press-release) var(--ease-smooth-out),background-color var(--press-hover-out) ease}
.yt-play svg{fill:currentColor}
@media (hover:hover) and (pointer:fine){.yt:hover .yt-play{background:var(--blue);transition-duration:var(--press-release),var(--press-hover-in)}}
.yt-play:active{scale:var(--press-scale)}
.yt-play:focus-visible{outline:2px solid var(--blue);outline-offset:3px;transition:none}
@media (prefers-reduced-motion:reduce){
  @view-transition{navigation:none}
  .nav-mobile,.nav-mobile.open{transform:none}
  .nav-mobile{visibility:hidden;opacity:0}.nav-mobile.open{visibility:visible;opacity:1}
  html.js .nav-mobile li,html.js .nav-mobile .m-acts{transform:none}
  .btn.is-loading::after{animation-duration:1600ms}
  .copy-label.is-swapping{filter:none}
}
/* Review fixes: comfortable line length, and bigger tap areas for text links on touch screens */
main p{max-width:70ch}
@media (pointer:coarse){
  a.lk,a.go,a.crumb,a.ig,.foot-col a,.supporters a{position:relative}
  a.lk::after,a.go::after,a.crumb::after,a.ig::after,.foot-col a::after,.supporters a::after{content:"";position:absolute;left:0;right:0;top:-10px;bottom:-10px}
  .foot-col{gap:12px}
}
@media (prefers-reduced-motion:reduce){
  .btn:active,.filters button:active,.strip-btn:active,.follow a:active,.linkgrid a:active,.ep-play:active{scale:none}
  .is-shaking,.pic,.thumb,.yt img,.t-check,.t-check path{animation:none !important}
  .t-check{opacity:1}.t-check path{stroke-dashoffset:0}
  html.js .pic img,html.js .thumb img,html.js .yt img{filter:none}
}
'''


def head(meta_html, css='', preload_extra=''):
    """meta_html: title, meta, og, canonical, ld+json, from the page. css: page CSS."""
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
{meta_html.strip()}
<meta name="theme-color" content="#F3F0EA">
<script>
  window.si = window.si || function () {{ (window.siq = window.siq || []).push(arguments); }};
</script>
<script defer src="/_vercel/speed-insights/script.js"></script>
<link rel="preload" href="/barlow-condensed-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/barlow-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/barlow-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
{preload_extra}<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<script>document.documentElement.classList.add('js')</script>
<style>{FONT_FACES}</style>
<style>{SHARED_CSS}{css}{MOTION_CSS}</style>
</head>
<body>
'''


def header(active=''):
    links = '\n    '.join(
        f'<a href="{h}" class="lk"{" aria-current=\"page\"" if k == active else ""}>{n}</a>' for n, h, k in NAV)
    mlinks = '\n    '.join(f'<li><a href="{h}">{n}</a></li>' for n, h, k in NAV)
    return f'''
<div class="wrap">
<header class="bar">
  <a href="/" class="logo" aria-label="CDF Music Group home">
    <span class="logo-bar" aria-hidden="true"></span>
    <span class="logo-cdf">CDF</span>
    <span class="logo-mg">Music Group</span>
  </a>
  <nav class="secs" aria-label="Sections">
    {links}
  </nav>
  <div class="acts">
    <a href="/#subscribe" class="btn btn-line">Subscribe</a>
    <a href="/submit" class="btn btn-ink">Apply for a session</a>
    <button class="nav-hamburger" id="hamburger" aria-label="Open menu" aria-expanded="false" aria-controls="mobileMenu">
      <span></span><span></span><span></span>
    </button>
  </div>
</header>
</div>

<div class="nav-mobile" id="mobileMenu">
  <ul>
    {mlinks}
    <li><a href="/sponsorship">Partner with us</a></li>
    <li><a href="/contact">Contact</a></li>
  </ul>
  <div class="m-acts">
    <a href="/#subscribe" class="btn btn-line">Subscribe</a>
    <a href="/submit" class="btn btn-ink">Apply</a>
  </div>
</div>
'''


def apply_band(title='Write your own songs? Come play them.',
               body='A live session in our studio in Illinois, or a remote interview. Original music only.'):
    return f'''
<section class="apply" aria-labelledby="apply-title">
  <div class="wrap">
    <div class="apply-head">
      <span class="apply-bar" aria-hidden="true"></span>
      <h2 class="hd" id="apply-title">{title}</h2>
    </div>
    <div class="apply-body">
      <p>{body}</p>
      <a href="/submit" class="btn">Apply for a session</a>
    </div>
  </div>
</section>
'''


def footer():
    return '''
<div class="wrap">
<footer>
  <div class="foot">
    <div class="foot-brand">
      <a href="/" class="logo" aria-label="CDF Music Group home">
        <span class="logo-bar" aria-hidden="true"></span>
        <span class="logo-cdf" style="font-size:34px">CDF</span>
        <span class="logo-mg">Music Group</span>
      </a>
      <div>Independent music, filmed live in Illinois. Original artists only.</div>
    </div>
    <div class="foot-col">
      <span class="t">Read and watch</span>
      <a href="/sessions" class="lk">Sessions</a>
      <a href="/news" class="lk">News</a>
      <a href="/#gear" class="lk">Gear</a>
      <a href="/podcast" class="lk">Podcast</a>
    </div>
    <div class="foot-col">
      <span class="t">Work with us</span>
      <a href="/submit" class="lk">Artist submission</a>
      <a href="/sponsorship" class="lk">Partner with us</a>
      <a href="/contact" class="lk">Contact</a>
      <a href="/about" class="lk">About</a>
      <a href="mailto:info@cdfmusicgroup.com" class="lk">info@cdfmusicgroup.com</a>
    </div>
    <div class="foot-col">
      <span class="t">Supported by</span>
      <span>Shure</span>
      <span>Howler Brothers</span>
      <span>Thalia Capos</span>
    </div>
    <form class="foot-sub js-sub" novalidate>
      <label for="ft-email" class="field-label" style="color:var(--ink)">Get The CDF Letter</label>
      <div class="row">
        <input id="ft-email" class="field" type="email" name="email" autocomplete="email" placeholder="you@example.com" required>
        <button type="submit" class="btn btn-ink">Subscribe</button>
      </div>
      <div class="sub-msg" role="status"></div>
      <a href="/submit" class="apply-link">Apply for a session</a>
    </form>
  </div>
  <div class="foot-base">
    <div>&copy; 2026 CDF Music Group</div>
    <nav aria-label="Social">
      <a href="https://www.youtube.com/@CDFmusicgroup" target="_blank" rel="noopener" class="lk">YouTube</a>
      <a href="https://www.instagram.com/cdfmusicgroup" target="_blank" rel="noopener" class="lk">Instagram</a>
      <a href="https://www.facebook.com/profile.php?id=61581557305077" target="_blank" rel="noopener" class="lk">Facebook</a>
      <a href="https://www.tiktok.com/@cdfmusicgroup" target="_blank" rel="noopener" class="lk">TikTok</a>
      <a href="https://open.spotify.com/show/1cUt0AZMlUQqe6rze3kmJK" target="_blank" rel="noopener" class="lk">Spotify</a>
    </nav>
  </div>
</footer>
</div>
'''


SCRIPTS = '''
<script>
// MOBILE MENU
const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');
function setMenu(open) {
  mobileMenu.classList.toggle('open', open);
  hamburger.classList.toggle('open', open);
  hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
  hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  document.body.style.overflow = open ? 'hidden' : '';
}
hamburger.addEventListener('click', () => setMenu(!mobileMenu.classList.contains('open')));
mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });


// MOTION HELPERS (transitions.dev recipes): error shake and success check, used by every form
function cdfShake(el) {
  el.classList.add('is-error');
  el.classList.remove('is-shaking'); void el.offsetWidth; el.classList.add('is-shaking');
  setTimeout(() => el.classList.remove('is-shaking'), 300);
  const clear = () => el.classList.remove('is-error');
  el.addEventListener('input', clear, { once: true });
  el.addEventListener('change', clear, { once: true });
}
function cdfCheck(target, text) {
  target.textContent = '';
  const c = document.createElement('span');
  c.className = 't-check';
  c.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 9.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  target.append(c);
  if (text) target.append(document.createTextNode(text));
  requestAnimationFrame(() => c.setAttribute('data-state', 'in'));
}

// BUTTON LOADING: spinner inside the button, width held so nothing jumps
function cdfLoading(btn, on) {
  if (on) { btn.style.minWidth = btn.offsetWidth + 'px'; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true'); }
  else { btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); btn.style.minWidth = ''; }
}
// COPY BUTTONS: copy text, swap the label to a check and "Copied", then back
document.querySelectorAll('[data-copy]').forEach(btn => {
  const label = btn.querySelector('.copy-label') || btn;
  const original = label.textContent;
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(btn.dataset.copy); } catch (e) { window.location.href = 'mailto:' + btn.dataset.copy; return; }
    label.classList.add('is-swapping');
    setTimeout(() => { cdfCheck(label, 'Copied'); label.classList.remove('is-swapping'); }, 150);
    setTimeout(() => { label.classList.add('is-swapping'); setTimeout(() => { label.textContent = original; label.classList.remove('is-swapping'); }, 150); }, 2200);
  });
});
// VIDEOS: the real YouTube player loads only when someone taps play
document.querySelectorAll('.yt').forEach(box => {
  box.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = box.dataset.src + (box.dataset.src.includes('?') ? '&' : '?') + 'autoplay=1';
    f.title = box.dataset.title;
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen = true;
    box.replaceWith(f);
    f.focus();
  });
});
// SLIDING FILTER: one bar slides to the chosen filter instead of jumping
document.querySelectorAll('.filters').forEach(bar => {
  const btns = [...bar.querySelectorAll('button')];
  if (!btns.length) return;
  const pill = document.createElement('span');
  pill.className = 'f-pill'; pill.setAttribute('aria-hidden', 'true');
  bar.prepend(pill); bar.classList.add('has-pill');
  const move = animate => {
    const b = btns.find(x => x.getAttribute('aria-pressed') === 'true') || btns[0];
    if (!animate) pill.style.transition = 'none';
    pill.style.height = b.offsetHeight + 'px';
    pill.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop}px) scaleX(${b.offsetWidth / 100})`;
    if (!animate) { void pill.offsetWidth; pill.style.transition = ''; }
  };
  move(false);
  btns.forEach(b => b.addEventListener('click', () => requestAnimationFrame(() => move(true))));
  addEventListener('resize', () => move(false));
  if (document.fonts) document.fonts.ready.then(() => move(false));
});
// THUMBNAILS: soft pulse until each image arrives, then a quick fade in
document.querySelectorAll('.pic img, .thumb img, .yt img').forEach(img => {
  const box = img.parentElement;
  const done = () => box.classList.add('is-loaded');
  if (img.complete && img.naturalWidth) done();
  else { img.addEventListener('load', done); img.addEventListener('error', done); }
});

// NEWSLETTER SIGNUP: HubSpot Forms API (no embed, no iframe). Works for every form with class js-sub.
const HUBSPOT_PORTAL_ID = '245925121';
const HUBSPOT_FORM_GUID = '91a94f55-706a-4075-9ab7-ff3778b69ea8';
document.querySelectorAll('.js-sub').forEach(form => {
  const input = form.querySelector('input[type="email"]');
  const btn = form.querySelector('button[type="submit"]');
  const msg = form.querySelector('.sub-msg');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = input.value.trim();
    if (!email || !input.checkValidity()) {
      msg.textContent = 'Please enter a valid email.';
      cdfShake(input);
      input.focus();
      return;
    }
    btn.disabled = true;
    cdfLoading(btn, true);
    msg.textContent = '';
    try {
      const res = await fetch(
        `https://api.hsforms.com/submissions/v3/integration/submit/${HUBSPOT_PORTAL_ID}/${HUBSPOT_FORM_GUID}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: [{ name: 'email', value: email }],
            context: { pageUri: window.location.href, pageName: document.title }
          })
        }
      );
      if (!res.ok) throw new Error('Submission failed');
      input.value = '';
      input.disabled = true;
      cdfLoading(btn, false);
      btn.textContent = 'Subscribed';
      cdfCheck(msg, "You're in. Watch your inbox.");
    } catch (err) {
      msg.textContent = 'Something went wrong. Please try again.';
      cdfLoading(btn, false);
      btn.disabled = false;
      btn.textContent = 'Subscribe';
    }
  });
});
</script>

<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
<script defer src="/_vercel/insights/script.js"></script>
</body>
</html>
'''


def page(meta_html, body, active='', css='', apply=True, extra_scripts=''):
    return (head(meta_html, css) + header(active) + '\n<main>\n' + body + '\n</main>\n'
            + (apply_band() if apply else '') + footer() + extra_scripts + SCRIPTS)


def meta_from(soup):
    """Copy SEO tags from an existing page: title, description, canonical, robots, og:*, twitter:*, ld+json."""
    out = []
    h = soup.head
    if h.title:
        out.append(str(h.title))
    for t in h.find_all(['meta', 'link', 'script']):
        if t.name == 'meta' and (t.get('name') in ('description', 'robots') or (t.get('property') or '').startswith('og:')
                                 or (t.get('name') or '').startswith('twitter:')):
            out.append(str(t))
        elif t.name == 'link' and 'canonical' in (t.get('rel') or []):
            out.append(str(t))
        elif t.name == 'script' and t.get('type') == 'application/ld+json':
            out.append(str(t))
    res = '\n'.join(out)
    res = re.sub(r'(<title>[^<]*</title>)', lambda m: m.group(1).replace(' — ', ' | ').replace(' – ', ' | '), res)
    res = re.sub(r'(<meta (?:property|name)="(?:og:title|twitter:title)" content=")([^"]*)', lambda m: m.group(1) + m.group(2).replace(' — ', ' | ').replace(' – ', ' | '), res)
    return res
