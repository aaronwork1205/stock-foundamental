"""Extract Form 4 transactions without interpreting their economic intent."""
import json
import sys
import xml.etree.ElementTree as ET


def text(node, path):
    return node.findtext(path) or None


def extract(document):
    root = ET.fromstring(document)
    # EDGAR documents may use a default namespace; the element names are the
    # same in both forms, so normalize them before following the schema paths.
    for node in root.iter():
        if isinstance(node.tag, str) and node.tag.startswith('{'):
            node.tag = node.tag.split('}', 1)[1]
    if root.tag != 'ownershipDocument':
        raise ValueError('Not an ownership XML document')
    cik = root.findtext('./issuer/issuerCik')
    if not cik or not cik.isdigit():
        raise ValueError('Issuer CIK missing')
    owners = []
    for owner in root.findall('./reportingOwner'):
        owners.append({'name': text(owner, './reportingOwnerId/rptOwnerName'),
                       'cik': text(owner, './reportingOwnerId/rptOwnerCik'),
                       'officer_title': text(owner, './reportingOwnerRelationship/officerTitle'),
                       'director': text(owner, './reportingOwnerRelationship/isDirector'),
                       'officer': text(owner, './reportingOwnerRelationship/isOfficer')})
    transactions = []
    for path, derivative in [('./nonDerivativeTable/nonDerivativeTransaction', False),
                             ('./derivativeTable/derivativeTransaction', True)]:
        for transaction in root.findall(path):
            transactions.append({'issuer_cik': int(cik), 'transaction_date': text(transaction, './transactionDate/value'),
                                 'security_title': text(transaction, './securityTitle/value'),
                                 'transaction_code': text(transaction, './transactionCoding/transactionCode'),
                                 'direction': text(transaction, './transactionAmounts/transactionAcquiredDisposedCode/value'),
                                 'shares': text(transaction, './transactionAmounts/transactionShares/value'),
                                 'price': text(transaction, './transactionAmounts/transactionPricePerShare/value'),
                                 'derivative': derivative, 'owners': owners,
                                 'footnotes': [node.attrib.get('id') for node in transaction.iter('footnoteId') if node.attrib.get('id')]})
    return transactions


if __name__ == '__main__':
    json.dump(extract(sys.stdin.buffer.read()), sys.stdout)
