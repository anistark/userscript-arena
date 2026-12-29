FROM node:26-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-color-emoji ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV CHROME_PATH=/usr/bin/chromium
ENV CHROME_NO_SANDBOX=1
COPY harness/ /opt/userscript-arena/
ENV PREVIEW_HELD_OUT=/opt/userscript-arena/held-out.json
ENV PREVIEW_PORT=8080
USER node
CMD ["node", "/opt/userscript-arena/preview-server.mjs"]
