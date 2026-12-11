import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import esbuild from "esbuild";
import postcss from "postcss";

const CSS_ENTRY = "src/assets/css/main.css";
const SCRIPTS = {
  overview: "src/scripts/pages/overview.ts",
  explorer: "src/scripts/pages/explorer.ts",
  leaderboard: "src/scripts/pages/leaderboard.ts",
  log: "src/scripts/pages/log.ts",
  tabs: "src/scripts/pages/tabs.ts",
};

/** Compile Tailwind and bundle the page scripts into <out>/assets. Runs before every Eleventy build. */
export async function buildAssets({
  out,
  minify,
}: {
  out: string;
  minify: boolean;
}): Promise<void> {
  const dir = path.join(out, "assets");
  await mkdir(dir, { recursive: true });
  const cssOut = path.join(dir, "main.css");
  const [css] = await Promise.all([
    readFile(CSS_ENTRY, "utf8").then((src) =>
      postcss([tailwind({ optimize: minify ? { minify: true } : false })]).process(src, {
        from: CSS_ENTRY,
        to: cssOut,
      }),
    ),
    esbuild.build({
      entryPoints: SCRIPTS,
      outdir: dir,
      bundle: true,
      format: "esm",
      target: "es2022",
      minify,
      sourcemap: !minify,
      logLevel: "warning",
    }),
  ]);
  await writeFile(cssOut, css.css);
}
