import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  // Saída só ASCII: evita caracteres literais (ex.: U+FFFD) no bundle.
  esbuild: { charset: "ascii" },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { host: "::", port: 8080 },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
} as any);
