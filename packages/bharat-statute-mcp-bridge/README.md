https://statute.srigenmedia.com

# `@srigenmedia/bharat-statute-mcp`

Thin MIT stdio-to-Streamable-HTTP MCP bridge for **BharatStatute** (`com.srigenmedia/bharat-statute`): deterministic Indian DPDP Act 2023 & Rules 2025, CERT-In 6h vs 72h breach deadlines, 22-language consent notice checks, GST 18% / 0% LUT, and FEMA 23(R)/2026-RB EDF verification.

## Zero-PII & Non-Legal-Counsel Notice
- **Zero-PII Wire Invariant:** Never send raw Data Principal PII (names, emails, Aadhaar, PAN, phone numbers).
- **Disclaimer:** Deterministic statutory engineering oracle — not formal legal counsel.

## Quick Setup (`npx` Stdio Bridge)

Set `BHARAT_STATUTE_API_KEY` from `https://statute.srigenmedia.com` (never commit keys).

### Claude Desktop / Antigravity (`mcp_config.json`)
```json
{
  "mcpServers": {
    "bharat-statute": {
      "command": "npx",
      "args": ["-y", "@srigenmedia/bharat-statute-mcp"],
      "env": {
        "BHARAT_STATUTE_API_KEY": "${BHARAT_STATUTE_API_KEY}"
      }
    }
  }
}
```

### Cursor (`.cursor/mcp.json`) & VS Code (`.vscode/mcp.json`)
```json
{
  "servers": {
    "bharat-statute": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@srigenmedia/bharat-statute-mcp"],
      "env": {
        "BHARAT_STATUTE_API_KEY": "${env:BHARAT_STATUTE_API_KEY}"
      }
    }
  }
}
```

### Direct Streamable HTTP (`/mcp`)
```json
{
  "mcpServers": {
    "bharat-statute": {
      "type": "streamable-http",
      "url": "https://statute.srigenmedia.com/mcp",
      "headers": {
        "Authorization": "Bearer ${BHARAT_STATUTE_API_KEY}"
      }
    }
  }
}
```
