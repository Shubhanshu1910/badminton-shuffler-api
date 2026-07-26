# ── Build stage ──────────────────────────────────────────────────────────────
FROM node:22-alpine AS build

WORKDIR /app

# Install all deps (incl. dev) for the build.
COPY package*.json ./
RUN npm ci

# Generate the Prisma client, then compile the Nest app.
COPY . .
ARG DATABASE_URL=postgresql://dummy:dummy@localhost:5432/dummy
ENV DATABASE_URL=$DATABASE_URL

RUN npx prisma generate
RUN npm run build

# ── Runtime stage ────────────────────────────────────────────────────────────
FROM node:22-alpine AS runtime

WORKDIR /app
ENV NODE_ENV=production

# Only production deps in the final image.
COPY package*.json ./
RUN npm ci --omit=dev

# Prisma needs the schema + migrations at runtime to run `migrate deploy`,
# plus the generated client copied from the build stage.
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma ./node_modules/@prisma

# Railway injects PORT; the app reads it via ConfigService.
EXPOSE 3000

# Apply any pending migrations, then boot the compiled server.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]
