import unittest

from research.xbrl import extract


class DimensionalFactsTest(unittest.TestCase):
    def test_retains_axes_period_currency_and_issuer(self):
        xml = b'''<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance"
          xmlns:xbrldi="http://xbrl.org/2006/xbrldi" xmlns:gaap="urn:gaap">
          <xbrli:context id="c1"><xbrli:entity><xbrli:identifier>0000000012</xbrli:identifier>
            <xbrli:segment><xbrldi:explicitMember dimension="gaap:ProductAxis">issuer:CloudMember</xbrldi:explicitMember></xbrli:segment>
          </xbrli:entity><xbrli:period><xbrli:startDate>2025-01-01</xbrli:startDate><xbrli:endDate>2025-03-31</xbrli:endDate></xbrli:period></xbrli:context>
          <xbrli:context id="wrong"><xbrli:entity><xbrli:identifier>999</xbrli:identifier>
            <xbrli:segment><xbrldi:explicitMember dimension="gaap:ProductAxis">issuer:OtherMember</xbrldi:explicitMember></xbrli:segment>
          </xbrli:entity><xbrli:period><xbrli:instant>2025-03-31</xbrli:instant></xbrli:period></xbrli:context>
          <xbrli:unit id="u1"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit>
          <gaap:Revenue contextRef="c1" unitRef="u1" decimals="-6">12000000</gaap:Revenue>
          <gaap:Revenue contextRef="wrong" unitRef="u1">999</gaap:Revenue></xbrli:xbrl>'''
        facts = extract(xml, 12)
        self.assertEqual(len(facts), 1)
        self.assertEqual(facts[0]['value'], '12000000')
        self.assertEqual(facts[0]['unit'], 'USD')
        self.assertEqual(facts[0]['period_end'], '2025-03-31')
        self.assertEqual(facts[0]['dimensions'][0]['member'], 'issuer:CloudMember')


if __name__ == '__main__':
    unittest.main()
