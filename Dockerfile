FROM oven/bun:1-alpine

WORKDIR /app
COPY . .
RUN bun install --production
EXPOSE 3000

CMD ["bun", "start"]
