# ATLAS local host in a container. Mount repositories read-only at /repos.
FROM node:22-alpine
WORKDIR /atlas
COPY . .
EXPOSE 4777
USER node
# Binds all interfaces, so atlas prints a one-time access token (docker compose logs atlas).
CMD ["node", "server/atlas.mjs", "serve", "/repos", "--host", "0.0.0.0", "--no-open"]
