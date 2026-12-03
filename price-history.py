import json
import math
import sys
from datetime import datetime, time
from zoneinfo import ZoneInfo

import yfinance as yf


def main():
    stock = yf.Ticker(sys.argv[1])
    history = stock.history(period="5y", interval="1d", auto_adjust=False, actions=True,
                            raise_errors=True, timeout=8)
    metadata = stock.history_metadata
    currency = metadata.get("currency")
    if not isinstance(currency, str) or len(currency) != 3:
        raise ValueError("Missing quote currency")
    prices = []
    now = datetime.now(ZoneInfo('America/New_York'))
    for timestamp, row in history.iterrows():
        if timestamp.date() == now.date() and now.time() < time(16, 0):
            continue
        value = float(row['Close'])
        if math.isfinite(value) and value > 0:
            adjusted = float(row.get('Adj Close', float('nan')))
            dividend = float(row.get('Dividends', 0))
            split = float(row.get('Stock Splits', 0))
            prices.append({"traded_on": timestamp.date().isoformat(), "close": value,
                           "adjusted_close": adjusted if math.isfinite(adjusted) and adjusted > 0 else None,
                           "dividend": dividend if math.isfinite(dividend) and dividend > 0 else None,
                           "split_ratio": split if math.isfinite(split) and split > 0 else None})
    if not prices:
        raise ValueError("No closing prices")
    print(json.dumps({"currency": currency, "prices": prices}, allow_nan=False))


if __name__ == "__main__":
    main()
