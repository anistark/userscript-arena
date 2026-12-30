import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HtmlBasePlugin } from "@11ty/eleventy";
import { buildAssets } from "./config/assets.ts";
import { findPort, pinDevServerHost } from "./config/dev-server.ts";

const OUTPUT = "dist";

// The parts of Eleventy's config API this site uses.
interface EleventyConfig {
  on(event: "eleventy.before", fn: () => Promise<void>): void;
  addWatchTarget(target: string): void;
  addPassthroughCopy(map: Record<string, string>): void;
  addPlugin(plugin: unknown): void;
  addFilter(name: string, fn: (value: never) => unknown): void;
  addDataExtension(
    ext: string,
    opts: { parser: (c: string, p: string) => unknown; read: boolean },
  ): void;
  setServerOptions(opts: Record<string, unknown>): void;
}

export default async function (eleventyConfig: EleventyConfig) {
  const production = process.env.ELEVENTY_RUN_MODE === "build";

  eleventyConfig.on("eleventy.before", () => buildAssets({ out: OUTPUT, minify: production }));
  eleventyConfig.addWatchTarget("src/scripts/");
  eleventyConfig.addWatchTarget("src/assets/css/");
  eleventyConfig.addPassthroughCopy({ "src/assets/runs": "assets/runs" });
  eleventyConfig.addPassthroughCopy({ "src/assets/social/og.png": "assets/social/og.png" });
  eleventyConfig.addPlugin(HtmlBasePlugin);

  // TypeScript data files, loaded by Node's own type stripping
  eleventyConfig.addDataExtension("ts", {
    // A fresh import on every build, so `just dev` picks up new data without a restart
    parser: async (_contents, file) =>
      (await import(`${pathToFileURL(path.resolve(file)).href}?build=${Date.now()}`)).default,
    read: false,
  });

  // JSON safe to inline in a <script> element
  eleventyConfig.addFilter("json", (value: unknown) =>
    JSON.stringify(value).replaceAll("<", "\\u003c"),
  );
  // A big count in short form for the stat cards: 10667 -> 10.6K+, 12000 -> 12K, 1250000 -> 1.2M+. Cut, not rounded,
  // so a card never claims more than there is, and the plus says something was cut. Under 10,000 the number stays whole.
  // compactBase is the number the short form stands for (10600): where the card's count to the exact number starts
  const short = (value: unknown) => {
    const n = Number(value);
    if (!Number.isFinite(n) || Math.abs(n) < 10_000) return { text: String(value), base: n };
    const [div, unit] = Math.abs(n) >= 1_000_000 ? [1_000_000, "M"] : [1_000, "K"];
    const shown = Math.trunc((n / div) * 10) / 10;
    const base = Math.round(shown * div);
    return { text: `${shown}${unit}${base === n ? "" : "+"}`, base };
  };
  eleventyConfig.addFilter("compact", (value: unknown) => short(value).text);
  eleventyConfig.addFilter("compactBase", (value: unknown) => short(value).base);
  // Cache-busting query from the built file's contents
  eleventyConfig.addFilter("asset", (url: string) => {
    const hash = createHash("sha256")
      .update(readFileSync(path.join(OUTPUT, url)))
      .digest("hex")
      .slice(0, 10);
    return `${url}?v=${hash}`;
  });

  // Dev server: `just dev` on loopback, `just dev-host` on every interface (LAN and tailnet addresses are printed).
  // It starts on PORT (8080), or the next free port of the five after it, and stops with an error if none is free.
  if (process.env.ELEVENTY_RUN_MODE === "serve") {
    const lan = process.env.DEV_HOST === "1";
    pinDevServerHost(lan ? "::" : "127.0.0.1");
    // Chosen once per process: Eleventy re-runs this config when it changes, and the server holds the port by then
    const cache = globalThis as { uaDevPort?: number };
    cache.uaDevPort ??= await findPort(Number(process.env.PORT ?? 8080));
    const port = cache.uaDevPort;
    eleventyConfig.setServerOptions({ port, portReassignmentRetryCount: 0, showAllHosts: lan });
  }

  return {
    // GitHub Pages serves a project site under /<repo>/. HtmlBasePlugin prefixes every root-relative link with this.
    pathPrefix: process.env.PATH_PREFIX || "/",
    dir: { input: "src", output: OUTPUT, includes: "_includes", data: "_data" },
    templateFormats: ["njk"],
    htmlTemplateEngine: "njk",
  };
}
