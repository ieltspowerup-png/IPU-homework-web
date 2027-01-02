FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY checks.js server.js ./
RUN mkdir -p /app/store && chown node:node /app/store
# Dấu để biết đúng Dockerfile này đã được dùng
ENV CUSTOM_DOCKERFILE=yes
USER node
EXPOSE 3000
CMD ["node", "server.js"]
