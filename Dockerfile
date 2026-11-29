FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund && npx prisma generate
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && mkdir -p /data && chown node:node /data
ENV NODE_ENV=production DATA_DIR=/data WEB_HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["node","scripts/web.mjs","start"]
