# BioTarget AI web application
FROM node:24-bookworm-slim

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

WORKDIR /app

# Build-time placeholders: Next imports server modules while compiling, but the
# public pages are dynamic and do not query the database during the build.
ENV POSTGRES_URL="postgresql://build:build@127.0.0.1:5432/build"
ENV BETTER_AUTH_SECRET="build-time-placeholder-secret-at-least-32-characters"
ENV NEXT_PUBLIC_APP_URL="http://localhost:3000"

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build:ci

ENV NODE_ENV=production
EXPOSE 3000

# Migrations run once at container start; the worker only consumes jobs.
CMD ["sh", "-c", "pnpm db:migrate && pnpm start"]
