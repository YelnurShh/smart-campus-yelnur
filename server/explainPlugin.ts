import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";
import { EXPLAIN_LIMITS } from "../src/lib/explain/contract";
import { explainAvailability, settingsFromEnv } from "./explainService";

export const EXPLAIN_PATH = "/api/explain";

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLong = false;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      if (tooLong) return;
      size += chunk.length;
      if (size > limit) {
        tooLong = true; // stop buffering; the handler answers 413 and closes the socket
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/** Handles POST /api/explain. Exported separately so tests can call it over real HTTP. */
export async function handleExplain(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." });
  if (!(req.headers["content-type"] ?? "").startsWith("application/json")) {
    return send(res, 415, { error: "Content-Type must be application/json." });
  }
  const text = await readBody(req, EXPLAIN_LIMITS.requestBodyMaxBytes);
  if (text === null) {
    res.setHeader("connection", "close");
    res.on("finish", () => req.destroy());
    return send(res, 413, { error: "Request is too long." });
  }
  if (text.trim() === "") return send(res, 400, { error: "Request is empty." });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return send(res, 400, { error: "Request is not valid JSON." });
  }
  const result = await explainAvailability(data, settingsFromEnv(process.env));
  send(res, result.status, result.body);
}

/** Vite plugin: mounts the server-side adapter in `npm run dev` and `npm run preview`. */
export function explainApiPlugin(): Plugin {
  const handler = (req: IncomingMessage, res: ServerResponse) => {
    handleExplain(req, res).catch(() => send(res, 500, { error: "Explanation service failed." }));
  };
  return {
    name: "smart-campus-explain-api",
    configureServer(server) {
      server.middlewares.use(EXPLAIN_PATH, handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(EXPLAIN_PATH, handler);
    },
  };
}
