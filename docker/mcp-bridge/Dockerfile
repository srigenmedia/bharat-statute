FROM node:24-alpine

LABEL org.opencontainers.image.source="https://github.com/srigenmedia/bharat-statute"
LABEL org.opencontainers.image.title="BharatStatute MCP Bridge"
LABEL org.opencontainers.image.description="Thin MIT stdio-to-Streamable-HTTP MCP bridge for BharatStatute (statute.srigenmedia.com)"
LABEL org.opencontainers.image.licenses="MIT"

WORKDIR /app

COPY --chown=node:node packages/bharat-statute-mcp-bridge/package.json ./
COPY --chown=node:node packages/bharat-statute-mcp-bridge/LICENSE ./
COPY --chown=node:node packages/bharat-statute-mcp-bridge/README.md ./
COPY --chown=node:node packages/bharat-statute-mcp-bridge/bin ./bin
COPY --chown=node:node packages/bharat-statute-mcp-bridge/lib ./lib

USER node

ENTRYPOINT ["node", "/app/bin/bridge.mjs"]
