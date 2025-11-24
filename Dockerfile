# Playwright resmi imajını kullan (Chromium dahil)
FROM mcr.microsoft.com/playwright:v1.40.0-jammy

# Çalışma dizini
WORKDIR /app

# Node.js versiyonu kontrol
RUN node --version

# Package files
COPY package*.json ./

# Dependencies kur (production only)
RUN npm ci --only=production

# Uygulama dosyalarını kopyala
COPY src ./src

# Data klasörü oluştur
RUN mkdir -p /app/data

# Port
EXPOSE 3000

# Environment
ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/app/data/database.sqlite

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start
CMD ["node", "src/index.js"]