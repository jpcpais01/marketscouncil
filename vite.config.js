import { defineConfig } from "vite";
import markets from "./api/markets.js";
import history from "./api/history.js";

function serve(server) {
  server.middlewares.use("/api/markets", markets);
  server.middlewares.use("/api/history", history);
}
export default defineConfig({
  plugins: [
    {
      name: "local-api",
      configureServer: serve,
      configurePreviewServer: serve,
    },
  ],
  server: { port: 3000 },
});
