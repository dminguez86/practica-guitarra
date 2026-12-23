import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";

const ORT_ASSETS = [
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
];

/**
 * Serves onnxruntime-web WASM/MJS files at /ort/ in dev and copies them into dist/ort/ on build.
 */
function copyOrtAssetsPlugin(): Plugin {
  const ortDistDir = path.resolve(__dirname, "node_modules/onnxruntime-web/dist");
  return {
    name: "copy-ort-assets",
    configureServer(server) {
      server.middlewares.use("/ort", (req, res, next) => {
        const cleanName = (req.url || "").split("?")[0].replace(/^\/+/, "");
        if (!ORT_ASSETS.includes(cleanName)) return next();
        const filePath = path.join(ortDistDir, cleanName);
        if (!fs.existsSync(filePath)) return next();
        res.setHeader(
          "Content-Type",
          cleanName.endsWith(".wasm") ? "application/wasm" : "application/javascript"
        );
        fs.createReadStream(filePath).pipe(res);
      });
    },
    closeBundle() {
      const targetDir = path.resolve(__dirname, "dist/ort");
      fs.mkdirSync(targetDir, { recursive: true });
      for (const file of ORT_ASSETS) {
        const src = path.join(ortDistDir, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(targetDir, file));
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), copyOrtAssetsPlugin()],
  optimizeDeps: {
    exclude: ["onnxruntime-web"],
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
