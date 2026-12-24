"""Rebuilds every page of cdfmusicgroup.com, then the sitemap. Run from anywhere: python3 _build/build_all.py"""
import os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
for step in ['build_artists', 'build_sessions', 'build_home_news', 'build_pages', 'build_sitemap']:
    r = subprocess.run([sys.executable, os.path.join(here, step + '.py')], capture_output=True, text=True)
    if r.returncode:
        sys.exit(f'{step} failed:\n{r.stderr[-2000:]}')
    print(f'{step}: done')
