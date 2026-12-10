#!/usr/bin/env python3
"""Build Cellitaire: inject the questions and Cell Atlas pages into template.html.

Usage:  python3 dev/build.py            (CONTENT=sample python3 dev/build.py forces the sample content)

Content comes from dev/content/ (private) when it exists, else dev/content-sample/ (public).
Writes ../cellitaire.html, ../site/index.html, and ../site/cellitaire.html (the offline download).
"""
import base64, hashlib, json, os, random, re, sys
from collections import Counter
from pathlib import Path

DEV = Path(__file__).resolve().parent
ROOT = DEV.parent
TYPES = {'mc', 'riddle', 'tf', 'order', 'spot'}
TARGETS = {
    'animal': {'nucleus', 'nucleolus', 'rough-er', 'smooth-er', 'golgi', 'mitochondrion', 'membrane', 'lysosome', 'vesicle', 'ribosome'},
    'plant': {'nucleus', 'nucleolus', 'rough-er', 'smooth-er', 'golgi', 'mitochondrion', 'membrane', 'wall', 'chloroplast', 'vacuole', 'vesicle', 'ribosome'},
}
ATLAS_FIELDS = ('topic', 'art', 'name', 'tag', 'role', 'fact')
# Served with cellitaire.com so /cellitaire.html downloads instead of opening in the tab.
HEADERS = '''/cellitaire.html
  Content-Disposition: attachment; filename="cellitaire.html"
/cellitaire
  Content-Disposition: attachment; filename="cellitaire.html"
'''


def content_dir():
    """CONTENT=sample forces the sample; otherwise content/ if it exists, else content-sample/."""
    if os.environ.get('CONTENT') == 'sample' or not (DEV / 'content').is_dir():
        return DEV / 'content-sample'
    return DEV / 'content'


def check(q):
    t = q.get('type')
    assert t in TYPES, 'unknown type'
    for f in ('id', 'topic', 'prompt', 'explanation'):
        assert isinstance(q.get(f), str) and q[f].strip(), f'missing {f}'
    assert q.get('level') in (1, 2, 3), 'level must be 1-3'
    if t in ('mc', 'riddle'):
        c = q.get('choices')
        assert isinstance(c, list) and len(c) == 4, 'needs 4 choices'
        assert len({x.strip().lower() for x in c}) == 4, 'duplicate choices'
        assert q.get('key') in (0, 1, 2, 3), 'key must be 0-3'
    elif t == 'tf':
        assert isinstance(q.get('answer'), bool), 'answer must be true/false'
    elif t == 'order':
        st = q.get('steps')
        assert isinstance(st, list) and 3 <= len(st) <= 6, 'needs 3-6 steps'
        assert len({x.strip().lower() for x in st}) == len(st), 'duplicate steps'
    elif t == 'spot':
        assert q.get('cell') in TARGETS, 'cell must be animal or plant'
        assert q.get('target') in TARGETS[q['cell']], 'target not in that diagram'


def art_names(template):
    """The keys of the template's ART map: the pictures an Atlas page can use."""
    block = re.search(r'\nconst ART = \{(.*?)\n\};', template, re.S)
    assert block, 'ART map missing from template'
    return set(re.findall(r'^  ([a-z]+): `', block.group(1), re.M))


def load_questions(src):
    questions, errors = [], []
    files = sorted((src / 'questions').glob('*.json'))
    if not files:
        errors.append(f'no question files in {src / "questions"}')
    for f in files:
        for i, q in enumerate(json.loads(f.read_text())):
            try:
                check(q)
                questions.append(q)
            except AssertionError as e:
                errors.append(f'{f.name} #{i+1} ({q.get("id")}): {e}')
    dupes = [k for k, n in Counter(q['id'] for q in questions).items() if n > 1]
    errors += [f'duplicate id: {d}' for d in dupes]
    return questions, errors


def load_atlas(src, arts):
    atlas, errors = json.loads((src / 'atlas.json').read_text()), []
    if not isinstance(atlas, list) or not atlas:
        return [], ['atlas.json must be a non-empty list']
    for i, e in enumerate(atlas):
        missing = [f for f in ATLAS_FIELDS if not (isinstance(e.get(f), str) and e[f].strip())]
        if missing:
            errors.append(f'atlas.json #{i+1}: missing {", ".join(missing)}')
        elif e['art'] not in arts:
            errors.append(f'atlas.json #{i+1} ({e["topic"]}): no picture called "{e["art"]}" in the template')
    dupes = [k for k, n in Counter(e.get('topic') for e in atlas).items() if n > 1]
    errors += [f'atlas.json: duplicate topic {d}' for d in dupes]
    return atlas, errors


def inject(template, questions, atlas):
    # Spread correct answers across A-D in the stored data (the game also shuffles at display time).
    rng = random.Random(42)
    for q in questions:
        q.setdefault('enabled', True)
        if q['type'] in ('mc', 'riddle'):
            right = q['choices'][q['key']]
            rng.shuffle(q['choices'])
            q['key'] = q['choices'].index(right)
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    for mark in ('/*__QUESTIONS__*/[]', '/*__ATLAS__*/[]'):
        assert template.count(mark) == 1, f'placeholder {mark} missing from template'
    html = template.replace('/*__QUESTIONS__*/[]', js(questions)).replace('/*__ATLAS__*/[]', js(atlas))
    # Content Security Policy: allow only this page's own inline script (by its SHA-256), so no
    # injected or third-party script (e.g. a host's analytics beacon) can ever run.
    scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
    assert len(scripts) == 1, 'expected exactly one inline <script>'
    digest = base64.b64encode(hashlib.sha256(scripts[0].encode('utf-8')).digest()).decode()
    assert '__SCRIPT_HASH__' in html, 'CSP placeholder missing from template'
    return html.replace('__SCRIPT_HASH__', 'sha256-' + digest)


def build(src=None, root=ROOT):
    """Validate the content in src and write the game into root. Returns (html, questions, atlas)."""
    src = src or content_dir()
    template = (DEV / 'template.html').read_text()
    questions, errors = load_questions(src)
    atlas, atlas_errors = load_atlas(src, art_names(template))
    errors += atlas_errors
    if errors:
        sys.exit('Build failed:\n  ' + '\n  '.join(errors))
    html = inject(template, questions, atlas)
    site = root / 'site'
    site.mkdir(exist_ok=True)
    for out in (root / 'cellitaire.html', site / 'index.html', site / 'cellitaire.html'):
        out.write_text(html)
    (site / '_headers').write_text(HEADERS)
    return html, questions, atlas


if __name__ == '__main__':
    src = content_dir()
    _, questions, atlas = build(src)
    kind = 'SAMPLE content' if src.name == 'content-sample' else 'real content'
    print(f'Built cellitaire.html, site/index.html, and site/cellitaire.html from {kind} ({src.relative_to(ROOT)}): '
          f'{len(questions)} questions, {len(atlas)} Atlas pages')
    pages = {e['topic'] for e in atlas}
    for topic, n in Counter(q['topic'] for q in questions).items():
        print(f'  {n:3}  {topic}' + ('' if topic in pages else '  (no Atlas page)'))
