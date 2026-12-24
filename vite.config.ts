import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages は /jt-works/ 配下で公開する
  base: "/jt-works/",
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
