FROM node:22-alpine
WORKDIR /app
COPY server/package.json server/
RUN cd server && npm install --omit=dev
COPY server server
COPY supabase supabase
RUN mkdir -p /app/store && chown node:node /app/store
USER node
EXPOSE 3000
CMD ["node", "server/selftest.mjs"]
