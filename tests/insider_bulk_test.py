import io
import unittest
import zipfile

from research.insider_bulk import extract


class InsiderDatasetTest(unittest.TestCase):
    def test_filters_issuer_and_preserves_footnotes(self):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, 'w') as archive:
            archive.writestr('SUBMISSION.tsv',
                'ACCESSION_NUMBER\tISSUERCIK\tDOCUMENT_TYPE\tFILING_DATE\n'
                '0000000001-25-000001\t0000000012\t4\t03-JAN-2025\n'
                '0000000003-25-000001\n'
                '0000000002-25-000001\t0000000099\t4\t03-JAN-2025\n')
            archive.writestr('REPORTINGOWNER.tsv',
                'ACCESSION_NUMBER\tRPTOWNERNAME\tRPTOWNERCIK\tRPTOWNER_RELATIONSHIP\n'
                '0000000001-25-000001\tEXAMPLE OWNER\t0000000011\tDIRECTOR\n')
            archive.writestr('NONDERIV_TRANS.tsv',
                'ACCESSION_NUMBER\tNONDERIV_TRANS_SK\tSECURITY_TITLE\tTRANS_DATE\tTRANS_CODE\tTRANS_SHARES\tTRANS_SHARES_FN\tTRANS_PRICEPERSHARE\tTRANS_ACQUIRED_DISP_CD\n'
                '0000000001-25-000001\t1\tCommon Stock\t02-JAN-2025\tG\t100\tF1\t\tD\n'
                '0000000002-25-000001\t1\tOther\t02-JAN-2025\tS\t200\t\t10\tD\n')
            archive.writestr('DERIV_TRANS.tsv','ACCESSION_NUMBER\tDERIV_TRANS_SK\n')
        result = extract(buffer.getvalue(), 12)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]['filed'], '2025-01-03')
        self.assertEqual(result[0]['transaction_code'], 'G')
        self.assertEqual(result[0]['footnotes'], ['F1'])
        self.assertIsNone(result[0]['price'])
        self.assertEqual(result[0]['owners'][0]['name'], 'EXAMPLE OWNER')


if __name__ == '__main__':
    unittest.main()
