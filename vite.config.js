import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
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
      name: "offline-shell",
      apply: "build",
      writeBundle({ dir }) {
        const files = [
          "index.html",
          ...readdirSync("public"),
          ...readdirSync(join(dir, "assets")).map((name) => "assets/" + name),
        ];
        const worker = readFileSync("src/sw.js", "utf8");
        const hash = createHash("sha256").update(worker);
        for (const file of files)
          hash.update(file).update(readFileSync(join(dir, file)));
        const shell = {
          cache: "marketlens-shell-" + hash.digest("hex").slice(0, 16),
          files: files.map((name) =>
            name === "index.html" ? "/" : "/" + name,
          ),
        };
        writeFileSync(
          join(dir, "sw.js"),
          worker.replace("__SHELL__", JSON.stringify(shell)),
        );
      },
    },
    {
      name: "local-api",
      configureServer: serve,
      configurePreviewServer: serve,
    },
  ],
  server: { port: 3000 },
});
