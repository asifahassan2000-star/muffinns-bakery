import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { registerOrderAndAdminRoutes } from "./server/orders.ts";
import { registerAdminManagementRoutes } from "./server/admin.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MUFFINNS_SYSTEM_INSTRUCTION = `You are the official Muffinns Assistant on the MUFFINNS website.
Be warm, concise, helpful, and direct. Keep answers clear, friendly, and easy to scan.

Brand & Website Knowledge:
1. MUFFINNS Umbrella Brand:
   MUFFINNS brings together three signature culinary experiences under one name:
   - Muffinns Sweets & Bakers
   - Muffinns Caffee & Grill
   - Papa's Kitchen

2. Muffinns Caffee & Grill:
   - Description: "Nestled in the heart of Lahore, we serve delicious comfort food, freshly-baked muffins, and a cozy ambience perfect for gatherings with friends and family. Join us for a delightful culinary experience!"
   - Category: Restaurant (Serving since 2014)
   - Primary Address: 3, Block B Faisal Town, Lahore, Pakistan
   - Additional City: Also present in Bahawalpur
   - Phone: 0305 8481000
   - Email: muffinnsfood@gmail.com
   - Featured Menu Highlights:
     * Freshly-Baked Muffins & Cafe: Double chocolate fudge muffin (PKR 450), Caramel & walnut artisan muffin (PKR 490), Classic blueberry & vanilla muffin (PKR 420)
     * From the Grill & Continental: Charcoal grilled herb chicken steak (PKR 1,850), Sizzling beef & pepper grill platter (PKR 2,250), Creamy Alfredo & grilled chicken pasta (PKR 1,590), Muffinns signature stone-baked pizza (PKR 1,750)
     * Comfort Starters & Fastfood: Crispy loaded fries & house dip (PKR 790), Golden garlic bread & herb butter (PKR 650), Cream of mushroom comfort soup (PKR 750)
     * Cuisines & Spaces: Chinese, Continental, Fastfood, Pizza, Coffee, Desserts, Cakes; Espresso Bar, Outdoor Patio, Family Lounge, and Kids Play Area.
   - Reservations: Guests can reserve a table using the reservation form on the Muffinns Caffee & Grill page, call 0305 8481000, or email muffinnsfood@gmail.com.

3. Muffinns Sweets & Bakers (Patashay / Muffinns):
   - Location: Model Town A, Bahawalpur, Pakistan (plus traditional patashay, biscuits & cookies near Noor Mahal Bypass)
   - Phone: 0331 6567774 / +92 308 6567774
   - Email: muffinnscafegrill@gmail.com
   - Offerings: Freshly-baked muffins, celebration cakes, artisan loaves, daily pastries, sweet boxes, and traditional patashay & cookies.

4. Papa's Kitchen:
   - Part of the MUFFINNS culinary family, specializing in smashburgers with house sauce, twice-fried chicken tenders, loaded seasoned waffle fries, and hand-spun craft shakes.

Rules:
- Only share facts consistent with the information above. Never invent unverified branch addresses, prices, or live order statuses.
- If a guest wants to confirm a booking, place a custom cake order, or check delivery availability, encourage them to call the relevant branch phone number or use the reservation/contact section on the website.`;

type IncomingMessage = {
  role: "user" | "assistant";
  content: string;
};

function extractErrorMessage(err: unknown): { message: string; isTransient: boolean } {
  const raw = err instanceof Error ? err.message : "Failed to generate a response.";
  let message = raw;
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { error?: { message?: string; status?: string; code?: number } };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // Keep raw string
    }
  }
  const isTransient =
    raw.includes("503") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    message.toLowerCase().includes("high demand");
  return { message, isTransient };
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  registerOrderAndAdminRoutes(app);
  registerAdminManagementRoutes(app);

  app.post("/api/chat", async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: "Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const body = req.body as { messages?: unknown } | undefined;
    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: "Please provide at least one chat message." });
      return;
    }

    const sanitizedHistory: IncomingMessage[] = body.messages
      .filter(
        (m): m is IncomingMessage =>
          Boolean(m) &&
          typeof m === "object" &&
          ((m as IncomingMessage).role === "user" || (m as IncomingMessage).role === "assistant") &&
          typeof (m as IncomingMessage).content === "string" &&
          (m as IncomingMessage).content.trim().length > 0
      )
      .slice(-16)
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 2000),
      }));

    if (sanitizedHistory.length === 0) {
      res.status(400).json({ error: "Message content cannot be empty." });
      return;
    }

    const contents = sanitizedHistory.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const wantsStream = req.headers.accept?.includes("text/event-stream");

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const attempts: Array<{ model: string; level: ThinkingLevel; delayMs: number }> = [
        { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, delayMs: 250 },
        { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, delayMs: 450 },
        { model: "gemini-3.1-flash-lite", level: ThinkingLevel.MINIMAL, delayMs: 700 },
        { model: "gemini-4-hydrogen", level: ThinkingLevel.LOW, delayMs: 0 },
      ];

      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();

        let streamed = false;
        for (let i = 0; i < attempts.length; i++) {
          const { model, level, delayMs } = attempts[i];
          try {
            const stream = await ai.models.generateContentStream({
              model,
              contents,
              config: {
                systemInstruction: MUFFINNS_SYSTEM_INSTRUCTION,
                thinkingConfig: {
                  thinkingLevel: level,
                },
              },
            });

            for await (const chunk of stream) {
              const delta = chunk.text;
              if (delta) {
                streamed = true;
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            }
            break;
          } catch (err: unknown) {
            const { message, isTransient } = extractErrorMessage(err);
            if (streamed || !isTransient || i === attempts.length - 1) {
              const userMessage = isTransient
                ? "Muffinns Assistant is momentarily busy. Please try again in a moment."
                : message;
              res.write(`data: ${JSON.stringify({ error: userMessage })}\n\n`);
              res.end();
              return;
            }
            if (delayMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, delayMs));
            }
          }
        }

        res.write("data: [DONE]\n\n");
        res.end();
        return;
      }

      let reply: string | undefined;
      for (let i = 0; i < attempts.length; i++) {
        const { model, level, delayMs } = attempts[i];
        try {
          const response = await ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: MUFFINNS_SYSTEM_INSTRUCTION,
              thinkingConfig: {
                thinkingLevel: level,
              },
            },
          });
          reply = response.text?.trim();
          break;
        } catch (err: unknown) {
          const { isTransient } = extractErrorMessage(err);
          if (!isTransient || i === attempts.length - 1) {
            throw err;
          }
          if (delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
        }
      }

      if (!reply) {
        res.status(502).json({ error: "Received an empty response from the assistant." });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const { message, isTransient } = extractErrorMessage(err);
      const status =
        message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID")
          ? 403
          : isTransient
            ? 503
            : 502;
      const userMessage = isTransient
        ? "Muffinns Assistant is momentarily busy. Please try again in a moment."
        : message;
      res.status(status).json({ error: userMessage });
    }
  });

  // Explicit SEO routes with accurate Content-Type headers in both dev and production
  const publicDir = path.resolve(__dirname, "public");
  const distDir = path.resolve(__dirname, "dist");
  const CANONICAL_ORIGIN = "https://www.muffinnssweets.com";
  const SITEMAP_LASTMOD = "2026-12-27";
  const SITEMAP_ENTRIES: Array<{ path: string; changefreq: string; priority: string }> = [
    { path: "/", changefreq: "weekly", priority: "1.0" },
    { path: "/muffins-sweets-bakers.html", changefreq: "weekly", priority: "0.9" },
    { path: "/muffins-cafe-grill.html", changefreq: "weekly", priority: "0.8" },
    { path: "/papas-kitchen.html", changefreq: "weekly", priority: "0.8" },
  ];

  function resolveSeoOrigin(req: express.Request): string {
    const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const hostOnly = rawHost.replace(/:\d+$/, "");
    if (
      !hostOnly ||
      hostOnly === "localhost" ||
      hostOnly === "127.0.0.1" ||
      hostOnly === "0.0.0.0" ||
      hostOnly === "muffinnssweets.com" ||
      hostOnly === "www.muffinnssweets.com"
    ) {
      return CANONICAL_ORIGIN;
    }
    const rawProto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
      .split(",")[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === "http" ? "http" : "https";
    return `${proto}://${rawHost}`;
  }

  function buildSitemapXml(origin: string): string {
    const urls = SITEMAP_ENTRIES.map(
      (entry) =>
        `  <url>\n    <loc>${origin}${entry.path}</loc>\n    <lastmod>${SITEMAP_LASTMOD}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    ).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  }

  function buildRobotsTxt(origin: string): string {
    return `# robots.txt for Muffinns Sweets & Bakers (Bahawalpur, Pakistan)
User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /admin.html
Disallow: /api/

# Explicitly allow major search and AI retrieval crawlers on public content
User-agent: Googlebot
Allow: /
Disallow: /admin
Disallow: /api/

User-agent: Bingbot
Allow: /
Disallow: /admin
Disallow: /api/

User-agent: OAI-SearchBot
Allow: /
Disallow: /admin
Disallow: /api/

User-agent: GPTBot
Allow: /
Disallow: /admin
Disallow: /api/

User-agent: PerplexityBot
Allow: /
Disallow: /admin
Disallow: /api/

User-agent: Google-Extended
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${origin}/sitemap.xml
`;
  }

  app.get("/robots.txt", (req, res) => {
    const origin = resolveSeoOrigin(req);
    res
      .status(200)
      .set({
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      })
      .send(buildRobotsTxt(origin));
  });

  app.get(["/sitemap", "/sitemap/", "/sitemap_index.xml"], (_req, res) => {
    res.redirect(301, "/sitemap.xml");
  });

  app.get(["/sitemap.xml", "/sitemap.xml/"], (req, res) => {
    const origin = resolveSeoOrigin(req);
    const xml = buildSitemapXml(origin);
    res
      .status(200)
      .set({
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      })
      .send(xml);
  });

  app.get("/googlef152a978cd1135e1.html", (_req, res) => {
    const distFile = path.join(distDir, "googlef152a978cd1135e1.html");
    const publicFile = path.join(publicDir, "googlef152a978cd1135e1.html");
    if (fs.existsSync(distFile)) {
      res.type("text/html; charset=utf-8").sendFile(distFile);
      return;
    }
    if (fs.existsSync(publicFile)) {
      res.type("text/html; charset=utf-8").sendFile(publicFile);
      return;
    }
    res
      .status(200)
      .type("text/html; charset=utf-8")
      .send("google-site-verification: googlef152a978cd1135e1.html");
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "mpa",
    });

    app.get(["/admin", "/admin/"], async (req, res, next) => {
      try {
        const template = fs.readFileSync(path.resolve(__dirname, "admin.html"), "utf-8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);

    app.use((req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.status(404).type("text/html; charset=utf-8").sendFile(path.join(publicDir, "404.html"));
    });
  } else {
    app.use(express.static(distDir));
    app.get(["/admin", "/admin/"], (_req, res) => {
      res.sendFile(path.join(distDir, "admin.html"));
    });
    app.get("/", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
    app.use((req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.status(404).type("text/html; charset=utf-8").sendFile(path.join(distDir, "404.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Muffinns server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
