FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY face/requirements.txt ./face/requirements.txt
RUN python3 -m venv .venv \
    && .venv/bin/python -m pip install --no-cache-dir -r face/requirements.txt

COPY src ./src
COPY face/worker.py ./face/worker.py
COPY models ./models
ENV NODE_ENV=production
RUN install -d -o node -g node /app/logs
USER node
CMD ["node", "src/server.js"]
