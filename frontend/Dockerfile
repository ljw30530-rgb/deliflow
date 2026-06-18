FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --prefer-offline

COPY . .

# 빌드 시점에 API_URL 을 Next.js 가 rewrites 에 사용
ARG API_URL=http://localhost:8000
ENV API_URL=${API_URL}

RUN npm run build

# ── 프로덕션 이미지 ──────────────────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public 2>/dev/null || true

# Railway 가 PORT 를 주입함
CMD ["node", "server.js"]
