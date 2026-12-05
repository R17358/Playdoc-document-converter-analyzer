# syntax=docker/dockerfile:1
# ONE image that runs everything (API + worker + Python service + built website).
# Used for cloud hosts such as Render. You do NOT need Docker to run Paperlane on your own PC.
#
# Optional build args (to make the image smaller / lighter on RAM):
#   INSTALL_OCR=false      skips Tesseract (OCR tools will say they are unavailable)
#   INSTALL_OFFICE=false   skips LibreOffice (Word/Excel/PowerPoint to PDF will say it is unavailable)

# ---- 1) build the website ----
FROM node:20-slim AS web
WORKDIR /build/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
ARG VITE_CONTACT_EMAIL=""
ARG VITE_MAX_UPLOAD_MB=50
ENV VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL VITE_MAX_UPLOAD_MB=$VITE_MAX_UPLOAD_MB
RUN npm run build

# ---- 2) API dependencies (pure JavaScript, so they can be copied between images) ----
FROM node:20-slim AS api
WORKDIR /build/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# ---- 3) final image: Python 3.12 + system tools + Node runtime ----
FROM python:3.12-slim-bookworm
ARG INSTALL_OCR=true
ARG INSTALL_OFFICE=true
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates fonts-dejavu-core \
 && if [ "$INSTALL_OCR" = "true" ]; then \
      apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin fonts-noto-core fonts-lohit-deva; fi \
 && if [ "$INSTALL_OFFICE" = "true" ]; then \
      apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc libreoffice-impress; fi \
 && rm -rf /var/lib/apt/lists/*
COPY --from=node:20-slim /usr/local/bin/node /usr/local/bin/node

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 NODE_ENV=production PYTHON_BIN=python PORT=10000
WORKDIR /app

COPY processing/requirements.txt processing/requirements.txt
RUN pip install --no-cache-dir -r processing/requirements.txt

COPY processing/app processing/app
COPY server/package.json server/package.json
COPY server/src server/src
COPY server/docs server/docs
COPY --from=api /build/server/node_modules server/node_modules
COPY --from=web /build/client/dist client/dist
COPY scripts scripts
COPY package.json package.json

# Non-root user; uploads live in /app/data/uploads (ephemeral on free cloud plans, files expire anyway)
RUN useradd -m -u 1000 app && mkdir -p /app/data/uploads && chown -R app:app /app/data
USER app

EXPOSE 10000
CMD ["node", "scripts/dev.mjs", "--prod"]
