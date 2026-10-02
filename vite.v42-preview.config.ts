import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist-v42-preview",
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(process.cwd(), "canvas-v42-preview.html"),
    },
  },
});
