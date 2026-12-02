import { execSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Stamp the git commit into the bundle so exports can name the exact build that made them.
function commit(): string {
  if (process.env.COMMIT_REF) return process.env.COMMIT_REF;
  try { return execSync("git rev-parse HEAD").toString().trim(); } catch { return "unknown"; }
}

export default defineConfig({
  plugins: [react()],
  define: { __COMMIT__: JSON.stringify(commit()) },
  // Oxigraph ships WebAssembly loaded relative to its own module; pre-bundling would break that path.
  optimizeDeps: { exclude: ["oxigraph"] },
  build: { target: "es2022", chunkSizeWarningLimit: 800 },
});
