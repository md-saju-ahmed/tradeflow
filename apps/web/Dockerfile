FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_INTERNAL_URL=http://api:8000

COPY package.json package-lock.json ./
RUN npm ci
COPY next.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npm run build

USER node
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
