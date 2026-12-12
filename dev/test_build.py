"""Checks for the Cellitaire build. Run from the repo root:  python3 -m unittest discover -s dev -p 'test_*.py'

The build tests use the sample content (dev/content-sample/) and write to a temp folder, so they
never touch site/ or cellitaire.html. The real-bank test runs only when dev/content/ exists.
"""
import base64, hashlib, json, os, re, shutil, subprocess, tempfile, unittest
from pathlib import Path
from unittest import mock

import build

SAMPLE = build.DEV / 'content-sample'
REAL = build.DEV / 'content'


def injected(html, name):
    """The JSON the build put in place of /*__NAME__*/[]."""
    m = re.search(r'const ' + name + r' = (\[.*?\]);\n', html, re.S)
    assert m, name + ' not found'
    return json.loads(m.group(1).replace('<\\/', '</'))


class SampleBuild(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.html, cls.questions, cls.atlas = build.build(SAMPLE, cls.tmp)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp)

    def test_writes_every_output(self):
        for rel in ('cellitaire.html', 'site/index.html', 'site/cellitaire.html'):
            self.assertEqual((self.tmp / rel).read_text(), self.html, rel)
        self.assertIn('/cellitaire.html\n  Content-Disposition: attachment', (self.tmp / 'site/_headers').read_text())

    def test_clearing_browser_note(self):
        self.assertIn('Clearing your browser’s history or site data also clears your progress and settings in this game, and the How to play instructions will show again.', self.html)

    def test_research_link(self):
        self.assertIn('<a href="https://extracredit.games/research/" target="_blank" rel="noopener">published research</a>', self.html)

    def test_placeholders_replaced(self):
        for mark in ('/*__QUESTIONS__*/', '/*__ATLAS__*/', '__SCRIPT_HASH__'):
            self.assertNotIn(mark, self.html)

    def test_injected_data_round_trips(self):
        self.assertEqual(injected(self.html, 'BUILTIN'), self.questions)
        self.assertEqual(injected(self.html, 'ATLAS'), self.atlas)

    def test_csp_hash_matches_script(self):
        script = re.search(r'<script>(.*?)</script>', self.html, re.S).group(1)
        digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
        self.assertIn(f"script-src 'sha256-{digest}'", self.html)

    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_script_parses(self):
        script = re.search(r'<script>(.*?)</script>', self.html, re.S).group(1)
        js = self.tmp / 'script.js'
        js.write_text(script)
        r = subprocess.run(['node', '--check', str(js)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_sample_reaches_every_screen(self):
        types = {q['type'] for q in self.questions}
        self.assertEqual(types, build.TYPES)
        self.assertEqual({q['cell'] for q in self.questions if q['type'] == 'spot'}, {'animal', 'plant'})
        pages = {e['topic'] for e in self.atlas}
        for topic in pages:
            self.assertGreaterEqual(sum(q['topic'] == topic for q in self.questions), 3, topic)
        self.assertTrue(any(q['topic'] not in pages for q in self.questions), 'a topic without an Atlas page')
        self.assertGreaterEqual(len(self.questions), 3, 'the bonus round asks 3 questions')

    def test_mc_keys_point_at_the_right_choice(self):
        source = {q['id']: q for f in (SAMPLE / 'questions').glob('*.json') for q in json.loads(f.read_text())}
        for q in self.questions:
            if q['type'] in ('mc', 'riddle'):
                s = source[q['id']]
                self.assertEqual(q['choices'][q['key']], s['choices'][s['key']], q['id'])


class ContentChoice(unittest.TestCase):
    def test_content_sample_forces_sample(self):
        with mock.patch.dict(os.environ, {'CONTENT': 'sample'}):
            self.assertEqual(build.content_dir(), SAMPLE)

    def test_default_prefers_real_content(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(build.content_dir(), REAL if REAL.is_dir() else SAMPLE)

    def test_bad_question_fails_the_build(self):
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / 'content'
            shutil.copytree(SAMPLE, src)
            (src / 'questions' / 'bad.json').write_text(json.dumps([{'id': 'x', 'type': 'tf', 'topic': 't', 'level': 1, 'prompt': 'p', 'explanation': 'e'}]))
            with self.assertRaises(SystemExit):
                build.build(src, Path(d))


@unittest.skipUnless(REAL.is_dir(), 'real content (dev/content/) not present')
class RealContent(unittest.TestCase):
    def test_real_content_builds(self):
        with tempfile.TemporaryDirectory() as d:
            html, questions, atlas = build.build(REAL, Path(d))
        self.assertTrue(questions and atlas)
        self.assertEqual(injected(html, 'ATLAS'), atlas)


if __name__ == '__main__':
    unittest.main()
