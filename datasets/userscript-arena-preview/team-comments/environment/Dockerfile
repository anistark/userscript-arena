FROM node:26-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-color-emoji ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV CHROME_PATH=/usr/bin/chromium
ENV CHROME_NO_SANDBOX=1
RUN apt-get update && apt-get install -y --no-install-recommends tmux && rm -rf /var/lib/apt/lists/*
COPY harness/ /opt/userscript-arena/
COPY --chmod=755 preview /usr/local/bin/preview
WORKDIR /app
COPY snapshot.html /app/snapshot.html
RUN mkdir -p /app/work && chown -R node /app
