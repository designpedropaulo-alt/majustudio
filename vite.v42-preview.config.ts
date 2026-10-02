import { copyFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "v42-preview-root-entry",
      closeBundle() {
        copyFileSync(
          resolve(process.cwd(), "dist-v42-preview/canvas-v42-preview.html"),
          resolve(process.cwd(), "dist-v42-preview/index.html"),
        );
      },
    },
  ],
  build: {
    outDir: "dist-v42-preview",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        preview: resolve(process.cwd(), "canvas-v42-preview.html"),
        "croqui-runtime": resolve(process.cwd(), "src/client/canvas-v42/croqui/connected-runtime.ts"),
      },
      output: {
        entryFileNames: (chunk) => chunk.name === "croqui-runtime" ? "assets/croqui-runtime.js" : "assets/[name]-[hash].js",
      },
    },
  },
});
