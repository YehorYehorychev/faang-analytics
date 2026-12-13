import { lstatSync, readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { api } from "./server/api.ts";

function readRatingCheck() {
  try {
    return JSON.parse(readFileSync("local/rating-check.json", "utf8"));
  } catch {
    return undefined;
  }
}
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: "replay-notices",
      apply: "build",
      generateBundle() {
        // Worker dependencies live outside the main bundle's license manifest.
        const files = [
          "cs2parser/LICENSE",
          "cs2parser/ACKNOWLEDGEMENTS",
          "fzstd/LICENSE",
          "xxhash-wasm/LICENSE.md",
        ];
        const notices = files.map(
          (file) =>
            file + "\n\n" + readFileSync("node_modules/" + file, "utf8"),
        );
        this.emitFile({
          type: "asset",
          fileName: "replay-licenses.txt",
          source: [
            "Unmodified cs2parser source (MPL-2.0): https://www.npmjs.com/package/cs2parser/v/3.1.1",
            "@bufbuild/protobuf. Copyright 2021-2026 Buf Technologies, Inc. (Apache-2.0 AND BSD-3-Clause) https://github.com/bufbuild/protobuf-es",
            ...notices,
          ].join("\n\n"),
        });
      },
    },
    {
      // User-provided radar images stay out of public/, Git and production.
      name: "local-radar-images",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use("/__radars", (req, res) => {
          res.setHeader("Cache-Control", "private, no-store");
          res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
          res.setHeader("X-Content-Type-Options", "nosniff");
          const match = /^\/((?:cs|de)_[a-z0-9_]{1,48}\.png)$/.exec(
            req.url ?? "",
          );
          if (!match || req.method !== "GET") {
            res.writeHead(404).end();
            return;
          }
          try {
            const path = "local/radars/" + match[1];
            const info = lstatSync(path);
            if (!info.isFile() || info.size > 10 * 1024 * 1024) throw Error();
            const data = readFileSync(path);
            if (
              data.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
              data.readUInt32BE(16) !== data.readUInt32BE(20) ||
              data.readUInt32BE(16) > 4096 ||
              data.readUInt32BE(16) < 512
            )
              throw Error();
            res.setHeader("Content-Type", "image/png");
            res.end(data);
          } catch {
            res.writeHead(204).end();
          }
        });
      },
    },
    {
      name: "faang-local-api",
      configureServer(server) {
        const { FACEIT_API_KEY, FAANG_OWNER_ID } = loadEnv(
          mode,
          process.cwd(),
          ["FACEIT_", "FAANG_"],
        );
        server.middlewares.use("/api/faceit", async (req, res) => {
          try {
            if (req.method !== "POST") {
              res.writeHead(405).end();
              return;
            }
            let body = "";
            for await (const chunk of req) {
              body += chunk;
              if (body.length > 600) {
                res.writeHead(413).end();
                return;
              }
            }
            const request = new Request("http://localhost/api/faceit", {
              method: "POST",
              headers: {
                "content-type": req.headers["content-type"] || "",
                "sec-fetch-site": String(req.headers["sec-fetch-site"] || ""),
              },
              body,
            });
            const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
              req.socket.remoteAddress ?? "",
            );
            const result = await api(
              request,
              FACEIT_API_KEY,
              fetch,
              loopback ? FAANG_OWNER_ID : undefined,
              loopback && FAANG_OWNER_ID ? readRatingCheck() : undefined,
            );
            res
              .writeHead(result.status, Object.fromEntries(result.headers))
              .end(await result.text());
          } catch {
            res.writeHead(500).end();
          }
        });
      },
    },
  ],
  server: {
    cors: false,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/.git/**",
        "**/local/**",
        "**/private/**",
        "**/*.{pem,key,dem,dem.*,zst,gz,zip}",
      ],
    },
  },
  build: { target: "es2022", license: { fileName: "third-party-licenses.md" } },
}));
