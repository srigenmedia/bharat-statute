#!/usr/bin/env node
import { realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import readline from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createBridgeClient, DEFAULT_MCP_URL, sanitizeDiagnosticText } from "../lib/transport.mjs";

export function startStdioBridge({
  input = process.stdin,
  output = process.stdout,
  errorOutput = process.stderr,
  env = process.env,
  fetchFn = globalThis.fetch,
  sleepFn = undefined,
} = {}) {
  const apiKey = String(env.BHARAT_STATUTE_API_KEY || "").trim();
  const url = String(env.BHARAT_STATUTE_MCP_URL || DEFAULT_MCP_URL).trim() || DEFAULT_MCP_URL;
  const timeoutMs = Number(env.BHARAT_STATUTE_TIMEOUT_MS || "2000");
  const baseDelayMs = Number(env.BHARAT_STATUTE_BASE_DELAY_MS || "20");

  const client = createBridgeClient({
    url,
    apiKey,
    fetchFn,
    sleepFn,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 2000,
    baseDelayMs: Number.isFinite(baseDelayMs) && baseDelayMs >= 0 ? baseDelayMs : 20,
    logErr: (line) => errorOutput.write(`${sanitizeDiagnosticText(line, apiKey)}\n`),
  });

  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  const writeLine = (obj) => output.write(`${JSON.stringify(obj)}\n`);

  const donePromise = new Promise((resolve) => {
    const queue = [];
    let running = false;

    async function drain() {
      if (running) return;
      running = true;
      while (queue.length > 0) {
        const line = queue.shift();
        if (!line) continue;
        let req;
        try {
          req = JSON.parse(line);
        } catch {
          writeLine({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
          continue;
        }
        const outcome = await client.sendJsonRpc(req);
        if (outcome.response && req.id !== undefined) {
          writeLine(outcome.response);
        } else if (outcome.response && outcome.response.error) {
          writeLine(outcome.response);
        }
      }
      running = false;
    }

    rl.on("line", (rawLine) => {
      const trimmed = rawLine.trim();
      if (!trimmed) return;
      queue.push(trimmed);
      void drain();
    });

    rl.on("close", async () => {
      while (running || queue.length > 0) {
        await delay(5);
      }
      resolve();
    });
  });

  return donePromise;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return path.resolve(realpathSync(process.argv[1])) === path.resolve(realpathSync(fileURLToPath(import.meta.url)));
  } catch {
    return false;
  }
}
if (isMainModule()) {
  await startStdioBridge();
}
