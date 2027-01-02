FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY checks.js server.js ./
RUN mkdir -p /app/data && chown node:node /app/data
# Dấu để biết đúng Dockerfile này đã được dùng
ENV CUSTOM_DOCKERFILE=yes
USER node
EXPOSE 3000
CMD ["node", "server.js"]
