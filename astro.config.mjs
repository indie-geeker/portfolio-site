// https://astro.build/config
import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { unified } from "@astrojs/markdown-remark";

const SITE_URL = process.env.PUBLIC_SITE_URL || "https://indiegeeker.com/";
const siteUrl = new URL(SITE_URL);

export default defineConfig({
  compressHTML: true,
  security: {
    allowedDomains: [
      {
        hostname: siteUrl.hostname,
        protocol: siteUrl.protocol.slice(0, -1),
        port: siteUrl.port || undefined,
      },
    ],
  },
  markdown: {
    processor: unified(),
    shikiConfig: {
      theme: "github-dark",
      wrap: true,
    },
  },
  envPrefix: "PUBLIC_",
  site: SITE_URL,
  base: "/",
  adapter: node({ mode: "standalone", experimentalDisableStreaming: true }),
  integrations: [mdx(), react()],
  vite: {
    plugins: [tailwindcss()],
  },
  css: {
    preprocessorOptions: {
      sass: {
        api: "modern",
      },
    },
  },
});
