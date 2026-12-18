FROM node:24-bookworm-slim
WORKDIR /srv
COPY server.cjs .
COPY admin ./admin
CMD ["node","server.cjs"]
