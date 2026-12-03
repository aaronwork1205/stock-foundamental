import unittest

from research.ownership import extract


class OwnershipTest(unittest.TestCase):
    def test_preserves_nonmarket_codes_footnotes_and_missing_price(self):
        xml = b'''<ownershipDocument><issuer><issuerCik>0000012</issuerCik></issuer>
          <reportingOwner><reportingOwnerId><rptOwnerName>EXAMPLE OWNER</rptOwnerName>
          <rptOwnerCik>0000001</rptOwnerCik></reportingOwnerId></reportingOwner>
          <nonDerivativeTable><nonDerivativeTransaction>
          <securityTitle><value>Common Stock</value></securityTitle>
          <transactionDate><value>2025-03-01</value></transactionDate>
          <transactionCoding><transactionCode>G</transactionCode></transactionCoding>
          <transactionAmounts><transactionShares><value>100</value><footnoteId id="F1"/></transactionShares>
          <transactionPricePerShare><footnoteId id="F2"/></transactionPricePerShare>
          <transactionAcquiredDisposedCode><value>D</value></transactionAcquiredDisposedCode></transactionAmounts>
          </nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>'''
        result = extract(xml)
        self.assertEqual(result[0]['issuer_cik'], 12)
        self.assertEqual(result[0]['transaction_code'], 'G')
        self.assertEqual(result[0]['shares'], '100')
        self.assertIsNone(result[0]['price'])
        self.assertEqual(result[0]['footnotes'], ['F1', 'F2'])
        self.assertEqual(result[0]['owners'][0]['name'], 'EXAMPLE OWNER')
        namespaced = xml.replace(b'<ownershipDocument>', b'<ownershipDocument xmlns="urn:sec:test">')
        self.assertEqual(extract(namespaced), result)


if __name__ == '__main__':
    unittest.main()
