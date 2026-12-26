import { parentPort, workerData } from "node:worker_threads";
import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import type { ParsedPage } from "./parse-page.js";

// Reads the title and the main text of a page
function extractPage({ html, url }: { html: string; url: string }): ParsedPage {
  const { document } = new JSDOM(html, { url }).window;
  const title =
    document.querySelector("title")?.textContent?.trim() ||
    document.querySelector('meta[property="og:title"]')?.getAttribute("content") ||
    document.querySelector('meta[name="title"]')?.getAttribute("content") ||
    "";

  try {
    // Readability changes the document, so it works on a copy
    const article = new Readability(document.cloneNode(true) as Document).parse();
    if (article?.textContent) {
      return { title, text: collapseWhitespace(article.textContent) };
    }
  } catch {
    // Fall back to common content selectors
  }

  return { title, text: collapseWhitespace(extractBySelector(document)) };
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

// Fallback content extraction for pages Readability cannot parse
function extractBySelector(document: Document): string {
  // Remove non-content elements
  document
    .querySelectorAll(
      "script, style, nav, footer, header, aside, noscript, svg, iframe, form, .ads, .advertisement, .sidebar, .comments, .social-share"
    )
    .forEach((element) => element.remove());

  // Try to find main content area
  const contentSelectors = [
    "article",
    "main",
    '[role="main"]',
    ".post-content",
    ".article-content",
    ".entry-content",
    ".content",
    "#content",
    ".post",
    ".blog-post",
  ];

  for (const selector of contentSelectors) {
    const elements = [...document.querySelectorAll(selector)];
    if (elements.length > 0) {
      return elements.map((element) => element.textContent).join("");
    }
  }

  // Fallback to body if no content area found
  return document.body?.textContent || "";
}

parentPort?.postMessage(extractPage(workerData));
