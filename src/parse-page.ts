import { Worker } from "node:worker_threads";

export interface ParsedPage {
  title: string;
  text: string;
}

/**
 * Parses a page in a worker thread. A small page with deeply nested tags can keep
 * the parser busy for minutes, and in the main thread that would stop the server.
 */
export function parsePage(html: string, url: string, timeoutMs = 15000): Promise<ParsedPage> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./parse-worker.js", import.meta.url), {
      workerData: { html, url },
      resourceLimits: { maxOldGenerationSizeMb: 1024 },
      stdout: true, // stdout carries the MCP protocol
    });
    const timer = setTimeout(() => finish(new Error("Page took too long to parse")), timeoutMs);

    function finish(error: Error | null, page?: ParsedPage) {
      clearTimeout(timer);
      void worker.terminate();
      if (page) resolve(page);
      else reject(error);
    }

    worker.once("message", (page: ParsedPage) => finish(null, page));
    worker.once("error", (error: Error) => finish(error));
    worker.once("exit", () => finish(new Error("Page could not be parsed")));
  });
}
