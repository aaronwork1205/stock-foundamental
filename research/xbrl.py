"""Extract dimensional numeric facts from an SEC XBRL instance on stdin."""
import decimal
import json
import re
import sys
import xml.etree.ElementTree as ET

INSTANCE = '{http://www.xbrl.org/2003/instance}'
DIMENSIONS = '{http://xbrl.org/2006/xbrldi}'


def extract(document, cik):
    root = ET.fromstring(document)
    contexts = {}
    for context in root.findall(INSTANCE + 'context'):
        identifier = context.find('.//' + INSTANCE + 'identifier')
        identifier_value = identifier.text.strip() if identifier is not None and identifier.text else ''
        if not identifier_value.isdigit() or int(identifier_value) != int(cik):
            continue
        period = context.find(INSTANCE + 'period')
        if period is None:
            continue
        end = period.findtext(INSTANCE + 'endDate') or period.findtext(INSTANCE + 'instant')
        start = period.findtext(INSTANCE + 'startDate')
        if not end or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', end):
            continue
        axes = []
        for member in context.iter():
            if member.tag == DIMENSIONS + 'explicitMember':
                axes.append({'axis': member.attrib.get('dimension'), 'member': (member.text or '').strip(), 'kind': 'explicit'})
            elif member.tag == DIMENSIONS + 'typedMember':
                axes.append({'axis': member.attrib.get('dimension'), 'member': ''.join(member.itertext()).strip(), 'kind': 'typed'})
        if axes and all(axis['axis'] and axis['member'] for axis in axes):
            contexts[context.attrib['id']] = (start, end, axes)
    units = {}
    for unit in root.findall(INSTANCE + 'unit'):
        measures = [item.text for item in unit.iter(INSTANCE + 'measure') if item.text]
        if len(measures) == 1:
            units[unit.attrib['id']] = measures[0].split(':')[-1]
    facts = []
    for fact in root:
        context_id = fact.attrib.get('contextRef')
        unit = units.get(fact.attrib.get('unitRef'))
        if context_id not in contexts or not unit or fact.text is None:
            continue
        try:
            value = decimal.Decimal(fact.text.strip())
        except decimal.InvalidOperation:
            continue
        if not value.is_finite():
            continue
        start, end, axes = contexts[context_id]
        facts.append({'concept': fact.tag, 'context_id': context_id, 'dimensions': axes,
                      'period_start': start, 'period_end': end, 'unit': unit,
                      'value': str(value), 'decimals': fact.attrib.get('decimals')})
        if len(facts) > 50000:
            raise ValueError('Too many dimensional facts in one filing')
    return facts


if __name__ == '__main__':
    json.dump(extract(sys.stdin.buffer.read(), sys.argv[1]), sys.stdout, allow_nan=False)
