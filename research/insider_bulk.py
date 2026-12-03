"""Read one issuer from the SEC's quarterly Form 3/4/5 data set."""
import csv
import datetime
import decimal
import io
import json
import re
import sys
import zipfile


def date(value):
    if not value:
        return None
    for pattern in ('%d-%b-%Y', '%Y-%m-%d'):
        try:
            return datetime.datetime.strptime(value.strip(), pattern).date().isoformat()
        except ValueError:
            pass
    return None


def numeric(value):
    if not value:
        return None
    try:
        parsed = decimal.Decimal(value.strip())
        return str(parsed) if parsed.is_finite() else None
    except decimal.InvalidOperation:
        return None


def read_table(archive, name):
    match = next((item for item in archive.infolist() if item.filename.rsplit('/', 1)[-1].upper() == name + '.TSV'), None)
    if match is None or match.file_size > 300_000_000:
        raise ValueError('Missing or oversized SEC table: ' + name)
    with archive.open(match) as raw:
        stream = io.TextIOWrapper(raw, encoding='utf-8-sig', newline='')
        yield from csv.DictReader(stream, delimiter='\t')


def extract(document, issuer):
    with zipfile.ZipFile(io.BytesIO(document)) as archive:
        submissions = {}
        for row in read_table(archive, 'SUBMISSION'):
            cik = (row.get('ISSUERCIK') or '').strip()
            accession = (row.get('ACCESSION_NUMBER') or '').strip()
            filed = date(row.get('FILING_DATE'))
            if cik.isdigit() and int(cik) == int(issuer) and (row.get('DOCUMENT_TYPE') or '').strip() in ('4', '4/A') and filed and re.fullmatch(r'\d{10}-\d{2}-\d{6}', accession):
                submissions[accession] = filed
        owners = {accession: [] for accession in submissions}
        for row in read_table(archive, 'REPORTINGOWNER'):
            accession = row.get('ACCESSION_NUMBER')
            if accession in owners:
                owners[accession].append({'name': row.get('RPTOWNERNAME') or None,
                                          'cik': row.get('RPTOWNERCIK') or None,
                                          'relationship': row.get('RPTOWNER_RELATIONSHIP') or None,
                                          'officer_title': row.get('RPTOWNER_TITLE') or None})
        transactions = []
        for kind, derivative in [('NONDERIV_TRANS', False), ('DERIV_TRANS', True)]:
            for row in read_table(archive, kind):
                accession = row.get('ACCESSION_NUMBER')
                transaction_id = row.get(kind + '_SK')
                if accession not in submissions or not transaction_id:
                    continue
                transactions.append({'accession': accession, 'transaction_kind': kind,
                    'transaction_id': transaction_id, 'filed': submissions[accession],
                    'transaction_date': date(row.get('TRANS_DATE')), 'security_title': row.get('SECURITY_TITLE') or None,
                    'transaction_code': row.get('TRANS_CODE') or None, 'direction': row.get('TRANS_ACQUIRED_DISP_CD') or None,
                    'shares': numeric(row.get('TRANS_SHARES')), 'price': numeric(row.get('TRANS_PRICEPERSHARE')),
                    'derivative': derivative, 'owners': owners[accession],
                    'footnotes': [row[field] for field in ('SECURITY_TITLE_FN','TRANS_DATE_FN','TRANS_SHARES_FN','TRANS_PRICEPERSHARE_FN') if row.get(field)]})
                if len(transactions) > 50000:
                    raise ValueError('Too many issuer transactions')
        return transactions


if __name__ == '__main__':
    json.dump(extract(sys.stdin.buffer.read(), sys.argv[1]), sys.stdout, allow_nan=False)
