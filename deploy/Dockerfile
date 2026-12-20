# FitMetZorge app (online stand) for Render. Build context: the repository root.
#   docker build -f deploy/Dockerfile .
# Node 22 serves the app; Python 3.13 is the private backend behind it (127.0.0.1 only).
# No secret is baked in: every key and password is a Render environment value.

# 1) Node packages (only the official Anthropic SDK), production only.
FROM node:22-bookworm-slim AS deps
WORKDIR /app/_offline/phase6e_server_v1
COPY _offline/phase6e_server_v1/package.json _offline/phase6e_server_v1/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 2) Python 3.13 packages (psycopg, cryptography) in their own folder.
FROM python:3.13-slim-bookworm AS py
COPY _offline/phase6e_server_v1/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir --target /opt/pydeps -r /tmp/requirements.txt

# 3) Runtime: Node 22 base image plus the Python 3.13 interpreter from the official image (same Debian).
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 libffi8 zlib1g libbz2-1.0 liblzma5 libsqlite3-0 libexpat1 libuuid1 tzdata \
 && rm -rf /var/lib/apt/lists/*
COPY --from=py /usr/local/lib/python3.13 /usr/local/lib/python3.13
COPY --from=py /usr/local/lib/libpython3.13.so.1.0 /usr/local/lib/libpython3.13.so.1.0
COPY --from=py /usr/local/bin/python3.13 /usr/local/bin/python3.13
COPY --from=py /opt/pydeps /opt/pydeps
RUN ldconfig && python3.13 -c "import ssl,sqlite3,zlib;print('python ok')"
WORKDIR /app
COPY --chown=node:node . /app
COPY --from=deps --chown=node:node /app/_offline/phase6e_server_v1/node_modules /app/_offline/phase6e_server_v1/node_modules
ENV FMZ_MODE=hosted FMZ_PYTHON=python3.13 NODE_ENV=production PYTHONPATH=/opt/pydeps PYTHONDONTWRITEBYTECODE=1 PORT=10000
RUN python3.13 -c "import psycopg,cryptography;print('deps ok')"
USER node
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||10000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["sh","deploy/start.sh"]
