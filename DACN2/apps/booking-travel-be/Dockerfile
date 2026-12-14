FROM node:22-alpine AS manifests

WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/booking-travel-be/package.json apps/booking-travel-be/package.json
COPY apps/booking-travel-app/package.json apps/booking-travel-app/package.json

FROM manifests AS build
RUN npm ci --workspace @booking-travel/api --include-workspace-root --no-audit --no-fund

COPY apps/booking-travel-be/nest-cli.json apps/booking-travel-be/tsconfig.json apps/booking-travel-be/tsconfig.build.json apps/booking-travel-be/
COPY apps/booking-travel-be/prisma/schema.prisma apps/booking-travel-be/prisma/schema.prisma
COPY apps/booking-travel-be/src apps/booking-travel-be/src
RUN npm run prisma:generate --workspace @booking-travel/api \
    && npm run build --workspace @booking-travel/api

FROM manifests AS production-dependencies
RUN npm ci --workspace @booking-travel/api --omit=dev --omit=peer --ignore-scripts --no-audit --no-fund \
    && mkdir -p apps/booking-travel-be/node_modules
RUN rm -rf node_modules/prisma node_modules/@prisma/config node_modules/deepmerge-ts node_modules/effect

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app
COPY --from=production-dependencies /workspace/node_modules ./node_modules
COPY --from=production-dependencies /workspace/apps/booking-travel-be/node_modules ./apps/booking-travel-be/node_modules
COPY --from=build /workspace/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /workspace/apps/booking-travel-be/dist ./apps/booking-travel-be/dist
COPY --from=build /workspace/apps/booking-travel-be/package.json ./apps/booking-travel-be/package.json
RUN mkdir -p /app/.local-media && chown node:node /app/.local-media

WORKDIR /app/apps/booking-travel-be
USER node
EXPOSE 3000
CMD ["node", "dist/src/main.js"]
