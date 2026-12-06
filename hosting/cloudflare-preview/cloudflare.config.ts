import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "home-security-isolated-preview",
    compatibilityDate: "2026-12-06",
    entrypoint: "./worker.mjs",
    workersDev: false,
    previewUrls: false,
  },
});
