import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitroV2Plugin } from "@tanstack/nitro-v2-vite-plugin";
import viteReact from "@vitejs/plugin-react";
import viteTsConfigPaths from "vite-tsconfig-paths";

// Note: `srcDirectory` defaults to "src" in @tanstack/react-start — no
// override needed to get routes read from apps/mfi/src/routes.
export default defineConfig({
  plugins: [
    viteTsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart(),
    tailwindcss(),
    nitroV2Plugin({ preset: "node-server", compatibilityDate: "2026-09-20" }),
    viteReact(),
  ],
  // server: {
  //   port: Number(process.env.PORT ?? 3000),
  // },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: ["dev.mjb.test"],
  },
});
