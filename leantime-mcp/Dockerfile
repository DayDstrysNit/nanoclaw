FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including dev for build)
RUN npm ci

# Copy source files
COPY src/ ./src/
COPY tsconfig.json ./

# Build TypeScript
RUN npm run build

# Remove dev dependencies
RUN npm prune --production

# Environment variables (override in docker-compose)
ENV LEANTIME_URL=http://leantime_web:8080
ENV LEANTIME_API_KEY=
ENV LEANTIME_USER_ID=1
ENV ENABLE_REST_API=true
ENV REST_PORT=3002

EXPOSE 3002

CMD ["node", "dist/index.js"]
