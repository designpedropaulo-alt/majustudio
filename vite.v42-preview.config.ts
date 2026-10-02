import { copyFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    {
      name: "v42-preview-root-entry",
      closeBundle() {
        const source = resolve(process.cwd(), "canvas-v42-preview.html");
        copyFileSync(source, resolve(process.cwd(), "dist-v42-preview/index.html"));
        copyFileSync(source, resolve(process.cwd(), "dist-v42-preview/canvas-v42-preview.html"));
      },
    },
  ],
  build: {
    outDir: "dist-v42-preview",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        "croqui-runtime": resolve(process.cwd(), "src/client/canvas-v42/croqui/connected-runtime.ts"),
      },
      output: {
        entryFileNames: (chunk) => chunk.name === "croqui-runtime" ? "assets/croqui-runtime.js" : "assets/[name]-[hash].js",
      },
    },
  },
});
