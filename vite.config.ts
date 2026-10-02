import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        app: "index.html",
        "canvas-v42-preview": "canvas-v42-preview.html",
        "croqui-runtime": "src/client/canvas-v42/croqui/connected-runtime.ts",
      },
      output: {
        entryFileNames: (chunk) => chunk.name === "croqui-runtime"
          ? "assets/croqui-runtime.js"
          : "assets/[name]-[hash].js",
      },
    },
  },
});
