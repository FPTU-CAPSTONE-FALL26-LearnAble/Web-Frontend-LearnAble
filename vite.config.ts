import { defineConfig, loadEnv } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");

  return {
    server: {
      host: "localhost",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: env.VITE_PROXY_TARGET || "https://backend-learnable.onrender.com",
          changeOrigin: true,
          secure: true,
        },
      },
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
      globals: true,
      // Tests assert the default API path, whatever a developer's local .env points at.
      env: { VITE_API_BASE_URL: "/api/v1" },
      // Agent worktrees hold stale copies of the suite.
      exclude: [...configDefaults.exclude, ".claude/**"],
    },
  };
});
