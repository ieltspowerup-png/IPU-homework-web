# Một container: máy chủ API + giao diện web. Cần một PostgreSQL 16 đi kèm (xem server/README.md).

# Nén JS/CSS đúng như bản deploy GitHub Pages (tools/build/minify.mjs); mã trong repo không đổi.
FROM node:22-alpine AS web
WORKDIR /build
COPY tools/build/package.json tools/build/package-lock.json tools/build/
RUN npm ci --prefix tools/build --no-audit --no-fund
COPY tools/build/minify.mjs tools/build/
COPY public public
RUN node tools/build/minify.mjs public/app \
  && for f in public/app/src/*.js; do node --check "$f" || exit 1; done \
  && cp public/favicon.svg public/app/favicon.svg

FROM node:22-alpine
ENV NODE_ENV=production
ENV FILES_DIR=/app/store/files
WORKDIR /app
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev --no-audit --no-fund
COPY server/src server/src
COPY server/sql server/sql
COPY server/tools server/tools
COPY supabase/migrations supabase/migrations
COPY --from=web /build/public/app public/app
# Tệp tải lên nằm ở /app/store: PHẢI gắn ổ lưu bền vào đây, không thì mất sau mỗi lần deploy.
RUN mkdir -p /app/store/files && chown -R node:node /app/store
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-3000}/api/health" || exit 1
CMD ["node", "server/src/index.mjs"]
