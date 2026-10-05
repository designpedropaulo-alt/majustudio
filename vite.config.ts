import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        app: "index.html",
        "croqui-runtime": "src/client/canvas-v42/croqui/live-library-runtime.ts",
      },
      output: {
        entryFileNames: (chunk) => chunk.name === "croqui-runtime"
          ? "assets/croqui-runtime.js"
          : "assets/[name]-[hash].js",
      },
    },
  },
});
