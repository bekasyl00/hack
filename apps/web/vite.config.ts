import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  server: {
    proxy: {
      "/api":
        loadEnv(mode, process.cwd(), "").API_TARGET || "http://localhost:3000",
    },
  },
}));
