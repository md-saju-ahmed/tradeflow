FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci
COPY next.config.ts tsconfig.json ./
COPY src ./src
RUN npm run build

USER node
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
