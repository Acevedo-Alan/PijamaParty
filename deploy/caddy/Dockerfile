# Caddy with the frontend build (T-E0-06). Build context: repository root.
FROM node:24-alpine AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json frontend/.npmrc ./
RUN npm ci
COPY frontend/ ./
# RNF-25: analytics ids are build-time values (empty: no analytics and no consent banner)
ARG VITE_GA4_MEASUREMENT_ID=
ARG VITE_META_PIXEL_ID=
# T-E6-28: Brotli and gzip copies of the text files, which Caddy serves as they are (Caddyfile, precompressed)
RUN VITE_GA4_MEASUREMENT_ID="$VITE_GA4_MEASUREMENT_ID" VITE_META_PIXEL_ID="$VITE_META_PIXEL_ID" npm run build \
    && npm run precompress

FROM caddy:2.11.7-alpine
COPY deploy/caddy/Caddyfile /etc/caddy/Caddyfile
COPY deploy/caddy/maintenance.html /srv/maintenance/index.html
COPY --from=frontend /frontend/dist/ /srv/www/
