"""Writes sitemap.xml from the pages in the repo root. Pages marked noindex are left out."""
import glob, os, re, sys, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import ROOT

SITE = 'https://www.cdfmusicgroup.com'
CORE = [('', 'weekly', '1.0'), ('sessions', 'weekly', '0.9'), ('news', 'weekly', '0.9'), ('podcast', 'weekly', '0.9'),
        ('about', 'monthly', '0.7'), ('sponsorship', 'monthly', '0.7'), ('submit', 'monthly', '0.6'),
        ('contact', 'monthly', '0.6'), ('winners', 'monthly', '0.5'), ('contest', 'monthly', '0.5')]
today = datetime.date.today().isoformat()
core = {c[0] or 'index' for c in CORE}
artists = []
for f in sorted(glob.glob(f'{ROOT}/*.html')):
    slug = os.path.basename(f)[:-5]
    raw = open(f).read()
    if slug in core or 'noindex' in raw or 'class="art-head"' not in raw:
        continue
    artists.append((slug, 'monthly', '0.8'))
rows = [f'  <url><loc>{SITE}/{s}</loc><lastmod>{today}</lastmod><changefreq>{c}</changefreq><priority>{p}</priority></url>'
        for s, c, p in CORE + artists]
open(f'{ROOT}/sitemap.xml', 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                        + '\n'.join(rows) + '\n</urlset>\n')
print(f'sitemap: {len(rows)} pages')
