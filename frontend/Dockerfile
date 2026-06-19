FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --prefer-offline

COPY . .

# Next.js rewrites 목적지는 빌드 시점에 routes-manifest.json에 구워지므로
# Railway 환경변수를 ARG로 받아 next build에 주입
ARG API_URL=http://localhost:8000
ENV API_URL=$API_URL
ENV NODE_ENV=production

RUN npm run build

# ── 프로덕션 이미지 ──────────────────────────────────────────────────────
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

CMD ["node", "server.js"]
