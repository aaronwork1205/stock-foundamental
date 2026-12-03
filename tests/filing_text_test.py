import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / 'research' / 'filing-text.py'
spec = importlib.util.spec_from_file_location('filing_text', path)
filing_text = importlib.util.module_from_spec(spec)
spec.loader.exec_module(filing_text)


class FilingTextTest(unittest.TestCase):
    def test_omits_hidden_and_script_content_and_retains_visible_text(self):
        parser = filing_text.FilingText()
        parser.feed('''<html><head><title>Ignore</title></head><body>
          <div style="display:none"><span>Hidden</span><img src="x"></div>
          <script>Ignore this script.</script>
          <p>Revenue was <span>$10 billion</span> this quarter.</p>
          <p>We expect revenue to increase next quarter.</p></body></html>''')
        parser.flush()
        self.assertIn('Revenue was $10 billion this quarter.', parser.paragraphs)
        self.assertIn('We expect revenue to increase next quarter.', parser.paragraphs)
        self.assertNotIn('Hidden', ' '.join(parser.paragraphs))
        self.assertNotIn('Ignore', ' '.join(parser.paragraphs))


if __name__ == '__main__':
    unittest.main()
