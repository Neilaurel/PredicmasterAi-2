import * as cheerio from "cheerio";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { isSafePublicHttpUrl, safeFetchPublicUrl, scrapeHtmlTables } from "./sportsApis.ts";

export interface CheerioSelectorResult {
  url: string;
  title: string;
  selector: string;
  count: number;
  matches: Array<{ text: string; href?: string }>;
}

export interface CheerioRawFetchResult {
  url: string;
  status: number;
  contentType: string;
  kind: "json" | "html_text" | "text";
  data: unknown;
}

export async function extractByCssSelector(
  url: string,
  selector: string = "body",
  limit: number = 40
): Promise<CheerioSelectorResult> {
  if (!isSafePublicHttpUrl(url)) {
    throw new Error("URL non autorisée ou invalide (protection SSRF).");
  }

  const fetched = await safeFetchPublicUrl(url, {
    timeoutMs: 8000,
    maxRedirects: 4,
    maxBytes: 2 * 1024 * 1024
  });

  const finalUrl = fetched.finalUrl;
  const rawHtml = fetched.bodyText;
  const unwrappedHtml = rawHtml.replace(/<!--([\s\S]*?<table[\s\S]*?<\/table>[\s\S]*?)-->/gi, "$1");
  const $ = cheerio.load(unwrappedHtml);
  $("script, style, svg, noscript, iframe").remove();

  const maxItems = Math.max(1, Math.min(Number(limit) || 40, 100));
  const matches: Array<{ text: string; href?: string }> = [];

  $(selector).each((_, el) => {
    if (matches.length >= maxItems) return false;
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const href = $(el).attr("href") || $(el).find("a").first().attr("href");
    if (text || href) {
      matches.push({
        text: text.slice(0, 500),
        ...(href ? { href } : {})
      });
    }
  });

  return {
    url: finalUrl,
    title: $("title").text().trim(),
    selector,
    count: matches.length,
    matches
  };
}

export async function fetchPublicUrlRaw(
  url: string,
  maxChars: number = 8000
): Promise<CheerioRawFetchResult> {
  if (!isSafePublicHttpUrl(url)) {
    throw new Error("URL non autorisée ou invalide (protection SSRF).");
  }

  const fetched = await safeFetchPublicUrl(url, {
    headers: {
      Accept: "application/json,text/html,application/xhtml+xml,text/plain,*/*"
    },
    timeoutMs: 8000,
    maxRedirects: 4,
    maxBytes: 2 * 1024 * 1024
  });

  const finalUrl = fetched.finalUrl;
  const contentType = fetched.contentType;
  const rawBody = fetched.bodyText;
  const clampedLimit = Math.max(500, Math.min(Number(maxChars) || 8000, 30000));

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(rawBody);
      return {
        url: finalUrl,
        status: fetched.status,
        contentType,
        kind: "json",
        data: parsed
      };
    } catch {
      // Fallback to raw text
    }
  }

  if (contentType.includes("text/html")) {
    const $ = cheerio.load(rawBody);
    $("script, style, svg, noscript, iframe, nav, footer").remove();
    const cleanText = $("body").text().replace(/\s+/g, " ").trim().slice(0, clampedLimit);
    return {
      url: finalUrl,
      status: fetched.status,
      contentType,
      kind: "html_text",
      data: {
        title: $("title").text().trim(),
        excerpt: cleanText
      }
    };
  }

  return {
    url: finalUrl,
    status: fetched.status,
    contentType,
    kind: "text",
    data: rawBody.slice(0, clampedLimit)
  };
}

export const CHEERIO_MCP_TOOL_CATALOG = [
  {
    name: "cheerio_scrape_tables",
    description:
      "Extrait gratuitement les tableaux HTML structurés (scores, classements, mi-temps MT1/MT2) et extraits clés d'une URL publique via Cheerio.",
    inputSchema: {
      url: "string (URL publique HTTPS/HTTP)",
      selector: "string optionnel (ex: 'table', '.stats-table')"
    }
  },
  {
    name: "cheerio_extract_selectors",
    description:
      "Extrait les textes et liens correspondant à un sélecteur CSS précis sur une page web publique via Cheerio.",
    inputSchema: {
      url: "string (URL publique HTTPS/HTTP)",
      selector: "string (ex: 'h1', 'tr', '.event__match')",
      limit: "number optionnel (défaut: 40)"
    }
  },
  {
    name: "cheerio_fetch_raw",
    description:
      "Inspecte une réponse JSON brute d'API ou nettoie le texte HTML d'une URL publique (remplace Fetch MCP côté serveur, protégé SSRF).",
    inputSchema: {
      url: "string (URL publique HTTPS/HTTP)",
      maxChars: "number optionnel (défaut: 8000)"
    }
  }
];

export async function runCheerioMcpTool(
  toolName: string,
  args: Record<string, any>
): Promise<unknown> {
  switch (toolName) {
    case "cheerio_scrape_tables":
      return await scrapeHtmlTables(String(args.url || ""), args.selector ? String(args.selector) : undefined);
    case "cheerio_extract_selectors":
      return await extractByCssSelector(
        String(args.url || ""),
        args.selector ? String(args.selector) : "body",
        args.limit ? Number(args.limit) : 40
      );
    case "cheerio_fetch_raw":
      return await fetchPublicUrlRaw(
        String(args.url || ""),
        args.maxChars ? Number(args.maxChars) : 8000
      );
    default:
      throw new Error(`Outil Cheerio MCP inconnu : ${toolName}`);
  }
}

export function createCheerioMcpServer(): McpServer {
  const server = new McpServer({
    name: "smartpick-cheerio-mcp",
    version: "1.0.0"
  });

  server.registerTool(
    "cheerio_scrape_tables",
    {
      title: "Cheerio HTML Table Scraper",
      description:
        "Extrait les tableaux HTML structurés (scores, classements, mi-temps MT1/MT2) d'une page publique via Cheerio.",
      inputSchema: {
        url: z.string().url().describe("URL publique HTTPS/HTTP à inspecter"),
        selector: z.string().optional().describe("Sélecteur CSS des tableaux (par défaut: table)")
      }
    },
    async ({ url, selector }) => {
      const data = await scrapeHtmlTables(url, selector);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }]
      };
    }
  );

  server.registerTool(
    "cheerio_extract_selectors",
    {
      title: "Cheerio CSS Selector Extractor",
      description:
        "Extrait les textes et liens correspondant à un sélecteur CSS donné sur une page web publique.",
      inputSchema: {
        url: z.string().url().describe("URL publique HTTPS/HTTP à analyser"),
        selector: z.string().default("body").describe("Sélecteur CSS (ex: 'h1', 'table tr', '.score')"),
        limit: z.number().int().min(1).max(100).optional().describe("Nombre maximum d'éléments extraits")
      }
    },
    async ({ url, selector, limit }) => {
      const data = await extractByCssSelector(url, selector, limit);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }]
      };
    }
  );

  server.registerTool(
    "cheerio_fetch_raw",
    {
      title: "Cheerio Raw JSON & Text Fetch",
      description:
        "Récupère une réponse JSON brute d'API ou le texte nettoyé d'une page HTML publique (protection SSRF incluse).",
      inputSchema: {
        url: z.string().url().describe("URL publique HTTPS/HTTP à inspecter"),
        maxChars: z.number().int().min(500).max(30000).optional().describe("Limite de caractères pour les réponses texte/HTML")
      }
    },
    async ({ url, maxChars }) => {
      const data = await fetchPublicUrlRaw(url, maxChars);
      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }]
      };
    }
  );

  return server;
}

/**
 * Détecte les URLs publiques présentes dans un prompt utilisateur et extrait
 * automatiquement des faits vérifiés via Cheerio MCP pour ancrer la réponse IA.
 */
export async function enrichPromptWithCheerioUrls(text: string): Promise<{
  contextBlock: string;
  scrapedUrls: Array<{ title: string; url: string }>;
}> {
  const urlMatches = text.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
  const publicUrls = Array.from(new Set(urlMatches))
    .filter((u) => isSafePublicHttpUrl(u))
    .slice(0, 3);

  if (publicUrls.length === 0) {
    return { contextBlock: "", scrapedUrls: [] };
  }

  const settled = await Promise.allSettled(
    publicUrls.map(async (url) => {
      const [tablesRes, rawRes] = await Promise.allSettled([
        scrapeHtmlTables(url),
        fetchPublicUrlRaw(url, 4000)
      ]);
      const tables = tablesRes.status === "fulfilled" ? tablesRes.value : null;
      const raw = rawRes.status === "fulfilled" ? rawRes.value : null;
      return { url, tables, raw };
    })
  );

  const chunks: string[] = [];
  const scrapedUrls: Array<{ title: string; url: string }> = [];

  for (const item of settled) {
    if (item.status !== "fulfilled") continue;
    const { url, tables, raw } = item.value;
    const title = tables?.title || (typeof (raw?.data as any)?.title === "string" ? (raw?.data as any).title : url);
    scrapedUrls.push({ title: title || "Page Cheerio MCP", url });

    chunks.push(
      `[SOURCE CHEERIO MCP : ${url}]\n` +
        JSON.stringify(
          {
            title,
            tables: tables?.tables?.slice(0, 3) || [],
            jsonLd: tables?.jsonLd?.slice(0, 2) || [],
            ...(tables?.nextDataPreview ? { nextDataPreview: tables.nextDataPreview.slice(0, 1200) } : {}),
            snippets: tables?.snippets?.slice(0, 15) || [],
            rawPreview: raw?.kind === "json" ? raw.data : (raw?.data as any)?.excerpt || raw?.data
          },
          null,
          2
        ).slice(0, 6500)
    );
  }

  if (chunks.length === 0) {
    return { contextBlock: "", scrapedUrls: [] };
  }

  return {
    contextBlock: `\n\n--- DONNÉES EXTRAITES VIA CHEERIO MCP (TEMPS RÉEL) ---\n${chunks.join("\n\n")}`,
    scrapedUrls
  };
}
