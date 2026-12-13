import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// in local dev, /api/rpc is forwarded straight to the chain's rpc.
// on vercel, api/rpc.ts does the same job as a small serverless function.
const remote = process.env.VITE_NETWORK === "mainnet"
  ? "https://rpc.gno.land"
  : "https://rpc.onyx.testnets.gno.land";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api/rpc": { target: remote, changeOrigin: true, rewrite: () => "/" },
    },
  },
});
