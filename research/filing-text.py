"""Extract visible paragraphs from an SEC filing HTML document."""
from html.parser import HTMLParser
import json
import re
import sys


class FilingText(HTMLParser):
    void_tags = ('area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr')

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden = 0
        self.parts = []
        self.paragraphs = []

    def flush(self):
        value = re.sub(r'\s+', ' ', ''.join(self.parts)).strip()
        if value:
            self.paragraphs.append(value)
        self.parts = []

    def handle_starttag(self, tag, attrs):
        void = tag in self.void_tags
        attributes = dict(attrs)
        style = re.sub(r'\s+', '', attributes.get('style', '').lower())
        if self.hidden:
            if not void:
                self.hidden += 1
        elif tag in ('script', 'style', 'ix:hidden', 'head') or 'display:none' in style or 'visibility:hidden' in style:
            if not void:
                self.hidden = 1
        elif tag in ('p', 'div', 'tr', 'h1', 'h2', 'h3', 'h4', 'br'):
            self.flush()

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.void_tags:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if self.hidden:
            self.hidden -= 1
        elif tag in ('p', 'div', 'tr', 'h1', 'h2', 'h3', 'h4'):
            self.flush()

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


if __name__ == '__main__':
    parser = FilingText()
    parser.feed(sys.stdin.read())
    parser.flush()
    json.dump(parser.paragraphs, sys.stdout)
