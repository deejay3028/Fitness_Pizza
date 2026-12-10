# Compiles the TypeScript API and packages its runtime dependencies and migrations.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build:api

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3030
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist-api ./dist-api
COPY database/migrations ./database/migrations
USER node
EXPOSE 3030
CMD ["node", "dist-api/backend/src/server.js"]
