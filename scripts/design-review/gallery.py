"""Build a local gallery and contact sheets from actual Chromium screenshots."""
import base64
import html
import json
from pathlib import Path
from PIL import Image, ImageDraw
root = Path('browser-artifacts')
root.mkdir(exist_ok=True)
routes = ['overview', 'fundamentals', 'statements', 'valuation', 'market', 'research', 'filings']
for variant in ['before', 'after']:
    thumb = Image.new('RGB', (960, 4 * 324), '#10191f')
    draw = ImageDraw.Draw(thumb)
    for i, route in enumerate(routes):
        src = root / variant / (route + '-1440.jpg')
        if not src.exists():
            continue
        with Image.open(src) as im:
            im.thumbnail((478, 299))
            x, y = i % 2 * 480, i // 2 * 324
            thumb.paste(im, (x, y + 22))
            draw.text((x + 6, y + 3), variant.upper() + ' / ' + route.upper(), fill='#e5f4ee')
    name = variant + '-contact.jpg'
    thumb.save(root / name, quality=75, optimize=True)
    if (root / variant / 'overview-1440.jpg').exists():
        print('QA_FRAME ' + name + ' ' + base64.b64encode((root / name).read_bytes()).decode('ascii'))
for name in ['overview-1440.jpg', 'statements-1440.jpg','overview-390.jpg', 'fundamentals-1440.jpg','valuation-1440.jpg']:
    src = root / 'after' / name
    if src.exists():
        with Image.open(src) as im:
            im.thumbnail((1050, 860))
            im.save(root / ('preview-' + name), quality=76, optimize=True)
        preview = root / ('preview-' + name)
        print('QA_FRAME ' + preview.name + ' ' + base64.b64encode(preview.read_bytes()).decode('ascii'))
original = root / 'before' / 'overview-1440.jpg'
if original.exists():
    with Image.open(original) as im:
        im.thumbnail((1050,860))
        im.save(root / 'before-overview.jpg', quality=76, optimize=True)
    print('QA_FRAME before-overview.jpg ' + base64.b64encode((root / 'before-overview.jpg').read_bytes()).decode('ascii'))
rows = []
for route in routes:
    for w in (1440,1920,1280,768,390):
        name = route + '-' + str(w) + '.jpg'
        if (root / 'after' / name).exists() and (root / 'before' / name).exists():
            rows.append('<section><h2>'+route.title()+' · '+str(w)+' px</h2><div>'+''.join('<figure><figcaption>'+s.title()+'</figcaption><a href="'+s+'/'+name+'"><img loading="lazy" src="'+s+'/'+name+'"></a></figure>' for s in ['before','after'])+'</div></section>')
checks = json.loads((root / 'results.json').read_text()) if (root / 'results.json').exists() else {}
(root / 'index.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Stock fundamentals review</title><style>body{font:16px system-ui;background:#111b21;color:#e6edef;margin:24px}section>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0}figcaption{margin-bottom:.5em}img{width:100%;height:auto}a{color:#86dec3}section{margin:2rem 0}@media(max-width:650px){section>div{grid-template-columns:1fr}}</style><h1>Financial research workspace review</h1><p>Matched PostgreSQL observations on both revisions. Select an image for the original resolution.</p><p><a href="results.json">Machine-readable test results</a></p><ul>'+''.join('<li>'+html.escape(c['name'])+' · '+('Pass' if c['pass'] else 'Fail')+'</li>' for c in checks.get('checks',[]))+'</ul>'+''.join(rows)+'<h2>Interaction evidence</h2><ul>'+''.join('<li><a href="interaction/'+p.name+'">'+html.escape(p.stem)+'</a></li>' for p in sorted((root/'interaction').glob('*.jpg')))+'</ul></html>')
