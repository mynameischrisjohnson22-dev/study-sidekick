FROM node:24-bookworm-slim
WORKDIR /srv
COPY server.cjs .
CMD ["node","server.cjs"]
