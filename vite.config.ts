import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        app: resolve(process.cwd(), "index.html"),
        "canvas-v42-preview": resolve(process.cwd(), "canvas-v42-preview.html"),
        "croqui-runtime": resolve(process.cwd(), "src/client/canvas-v42/croqui/connected-runtime.ts"),
      },
      output: {
        entryFileNames: (chunk) => chunk.name === "croqui-runtime"
          ? "assets/croqui-runtime.js"
          : "assets/[name]-[hash].js",
      },
    },
  },
});
