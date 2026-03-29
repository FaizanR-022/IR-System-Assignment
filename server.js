import { createServer } from "http";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { parse as parseUrl } from "url";
import queryProcessor from "./query_processor.js";

const { loadIndexes, processQuery } = queryProcessor;

const __dirname = dirname(fileURLToPath(import.meta.url));

const PORT = 3000;

// Load indexes once at startup
console.log("Loading indexes...");
let invertedIndex, positionalIndex, totalDocs;
try {
  let data = loadIndexes();
  invertedIndex = data.invertedIndex;
  positionalIndex = data.positionalIndex;
  totalDocs = data.totalDocs;
  console.log(
    `Indexes loaded. ${totalDocs} documents, ${Object.keys(invertedIndex).length} terms.`,
  );
} catch (e) {
  console.error("Could not load indexes. Run: node build_index.js first!");
  console.error(e.message);
  process.exit(1);
}

// Simple router
const server = createServer((req, res) => {
  // Serve main HTML page
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(readFileSync(join(__dirname, "index.html"), "utf8"));
    return;
  }

  // Handle search query
  if (req.method === "GET" && req.url.startsWith("/search")) {
    let urlParams = parseUrl(req.url, true);
    let query = urlParams.query.q || "";

    if (!query.trim()) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Empty query" }));
      return;
    }

    try {
      let results = processQuery(
        query.trim(),
        invertedIndex,
        positionalIndex,
        totalDocs,
      );
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          query: query,
          results: results,
          count: results.length,
        }),
      );
    } catch (e) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Query error: " + e.message }));
    }
    return;
  }

  // 404
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`\nServer running at http://localhost:${PORT}`);
  console.log("Open that URL in your browser to use the IR system.\n");
});
