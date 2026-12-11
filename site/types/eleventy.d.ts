// Eleventy ships plain JavaScript. Declare only what this site imports.
declare module "@11ty/eleventy" {
  export const HtmlBasePlugin: unknown;
}

declare module "@11ty/eleventy-dev-server" {
  const EleventyDevServer: { prototype: object };
  export default EleventyDevServer;
}
