YT_DATES = {
 '8Em4fWVHuBo': '2026-11-26', 'fNJEWZrHnZ8': '2026-11-17', 'noBCb8xToNg': '2026-11-12', 'd6Y_9me4V_4': '2026-11-04',
 'uUqcsRqvwOU': '2026-10-28', 'fpJQLHesQOE': '2026-10-22', 'LO32KZJgtng': '2026-10-13', 'SqNdFL-GvsU': '2026-10-08',
 'Lar7zE2mvj0': '2026-09-30', 'e6cH-NdQcO0': '2026-09-14', 'bAy7TfaexO8': '2026-08-25', 'WW0g31yGw5E': '2026-08-13',
 'QTm2HpJ9uwA': '2026-07-30', 'GU3PF_FOCD4': '2026-07-29', 't0XXJhcAmHA': '2026-07-22', 'l9fJM29q1X0': '2026-06-24',
}


# Dates for videos added through the inbox (data/videos.json)
import json as _json, os as _os
_vf = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'data', 'videos.json')
if _os.path.exists(_vf):
    for _items in _json.load(open(_vf)).values():
        for _v in _items:
            if _v.get('date'):
                YT_DATES.setdefault(_v['id'], _v['date'][:10])
