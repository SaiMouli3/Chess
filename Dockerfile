FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public settings are baked into the browser bundle, so they are needed here as well as at run time.
ARG NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_SITE_NAME NEXT_PUBLIC_CONTACT_EMAIL NEXT_PUBLIC_LEGAL_ENTITY NEXT_PUBLIC_SOCIAL_INSTAGRAM NEXT_PUBLIC_SOCIAL_X
RUN npm run build && rm -rf .next/cache && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
# Everything is kept, including tsx, so the same image also runs `npm run migrate` and `npm run worker`.
COPY --from=build --chown=node:node /app ./
RUN mkdir -p .data && chown node:node .data
USER node
EXPOSE 3000
CMD ["npm", "start"]
