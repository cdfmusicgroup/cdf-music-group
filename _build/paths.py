"""Where everything lives. The build runs from any computer: paths are worked out from this file."""
import os
BUILD = os.path.dirname(os.path.abspath(__file__))   # this _build folder
ROOT = os.path.dirname(BUILD)                         # the repo root, where the live pages are written
SRC = os.path.join(BUILD, 'source')                   # original page content the builds read from
