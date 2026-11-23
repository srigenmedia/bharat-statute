# Official MCP Registry DNS Verification (`srigenmedia.com`)

Namespace `com.srigenmedia/bharat-statute` requires cryptographic domain ownership proof via an apex DNS TXT record on `srigenmedia.com`.

## 1. Generate Ed25519 Signing Key (Outside Git)

```bash
openssl genpkey -algorithm Ed25519 -out srigenmedia-mcp.pem
openssl pkey -in srigenmedia-mcp.pem -pubout -outform DER | tail -c 32 | base64
```

Store `srigenmedia-mcp.pem` strictly outside version control (never commit private keys).

## 2. Publish Apex DNS TXT Record

Add a TXT record on `srigenmedia.com` (TTL 300s):

```text
v=MCPv1; k=ed25519; p=<BASE64_ED25519_PUBLIC_KEY>
```

Verify propagation before authenticating:

```bash
dig +short TXT srigenmedia.com
```

## 3. Authenticate, Validate & Publish

```bash
mcp-publisher login dns --domain srigenmedia.com --private-key "$(cat srigenmedia-mcp.pem)"
mcp-publisher validate server.json
mcp-publisher publish server.json
```
