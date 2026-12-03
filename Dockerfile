FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv     && rm -rf /var/lib/apt/lists/*
RUN python3 -m venv /opt/yfinance && /opt/yfinance/bin/pip install --no-cache-dir 'yfinance>=0.2.66,<2'
ENV YFINANCE_PYTHON=/opt/yfinance/bin/python
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY *.mjs schema.sql price-history.py ./
COPY public ./public
COPY data ./data
COPY research ./research
COPY scripts/build-frontend.mjs ./scripts/
RUN npm run build
ENV NODE_ENV=production
USER node
CMD ["node","server.mjs"]
