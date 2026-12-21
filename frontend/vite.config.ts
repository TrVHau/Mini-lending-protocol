import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // Keep wagmi/viem/ox/@noble in a single chunk so Vite 8 / Rolldown
              // does not split them across circular chunks with WalletConnect's dynamic imports.
              name: "web3-vendor",
              test: /node_modules[\\/].*(viem|ox|@noble|@wagmi|wagmi|abitype)[\\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
