FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --prefer-offline

COPY . .

# standalone 빌드를 위해 NODE_ENV 명시
ENV NODE_ENV=production

RUN npm run build

# ── 프로덕션 이미지 ──────────────────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

# Railway 가 PORT 와 API_URL 을 런타임 환경변수로 주입
CMD ["node", "server.js"]
