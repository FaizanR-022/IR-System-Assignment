import { readFileSync, readdirSync, existsSync, writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---- Stopwords ----
function loadStopwords(filePath) {
  const content = readFileSync(filePath, "utf8");
  const words = content
    .split("\n")
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 0);
  return new Set(words);
}

// Simple Stemmer
// Basic suffix stripping
function stem(word) {
  if (word.length <= 3) return word;

  const suffixes = [
    ["isation", ""],
    ["ization", ""],
    ["ational", "ate"],
    ["nesses", ""],
    ["ments", ""],
    ["tions", ""],
    ["ness", ""],
    ["ment", ""],
    ["tion", ""],
    ["ingly", ""],
    ["edly", ""],
    ["ing", ""],
    ["ers", ""],
    ["ly", ""],
    ["er", ""],
    ["ed", ""],
    ["es", ""],
    ["s", ""],
  ];

  for (let [suffix, replacement] of suffixes) {
    if (word.endsWith(suffix) && word.length - suffix.length > 2) {
      return word.slice(0, word.length - suffix.length) + replacement;
    }
  }
  return word;
}

//  Tokenizer + Preprocessor
function preprocess(text, stopwords) {
  // lowercase
  text = text.toLowerCase();
  // remove punctuation / special chars
  text = text.replace(/[^a-z0-9\s]/g, " ");
  // split into tokens
  let tokens = text.split(/\s+/).filter((t) => t.length > 1);
  // remove stopwords + stem
  let result = [];
  for (let token of tokens) {
    if (!stopwords.has(token)) {
      result.push(stem(token));
    }
  }
  return result;
}

// Build both indexes
function buildIndexes(speechesDir, stopwords) {
  // invertedIndex: { term: [docId, docId, ...] }
  // positionalIndex: { term: { docId: [pos, pos, ...] } }
  let invertedIndex = {};
  let positionalIndex = {};

  // get all speech files sorted by number
  let files = readdirSync(speechesDir)
    .filter((f) => f.endsWith(".txt"))
    .sort((a, b) => {
      let numA = parseInt(a.match(/\d+/)[0]);
      let numB = parseInt(b.match(/\d+/)[0]);
      return numA - numB;
    });

  console.log(`Found ${files.length} speech files...`);

  files.forEach((file, docId) => {
    let filePath = join(speechesDir, file);
    let text = readFileSync(filePath, "utf8");
    let tokens = preprocess(text, stopwords);

    tokens.forEach((term, position) => {
      // --- Inverted Index ---
      if (!invertedIndex[term]) {
        invertedIndex[term] = [];
      }
      // only add docId once
      if (!invertedIndex[term].includes(docId)) {
        invertedIndex[term].push(docId);
      }

      // --- Positional Index ---
      if (!positionalIndex[term]) {
        positionalIndex[term] = {};
      }
      if (!positionalIndex[term][docId]) {
        positionalIndex[term][docId] = [];
      }
      positionalIndex[term][docId].push(position);
    });
  });

  console.log(`Indexed ${Object.keys(invertedIndex).length} unique terms.`);
  return { invertedIndex, positionalIndex, docCount: files.length };
}

// Main
const SPEECHES_DIR = join(__dirname, "speeches");
const STOPWORDS_FILE = join(__dirname, "Stopword-List.txt");

if (!existsSync(SPEECHES_DIR)) {
  console.error("speeches/ folder not found! Put the speech files there.");
  process.exit(1);
}

console.log("Loading stopwords...");
const stopwords = loadStopwords(STOPWORDS_FILE);

console.log("Building indexes...");
const { invertedIndex, positionalIndex, docCount } = buildIndexes(
  SPEECHES_DIR,
  stopwords,
);

// Save to JSON files
writeFileSync(
  join(__dirname, "inverted_index.json"),
  JSON.stringify(invertedIndex, null, 2),
);
writeFileSync(
  join(__dirname, "positional_index.json"),
  JSON.stringify(positionalIndex, null, 2),
);
writeFileSync(
  join(__dirname, "doc_count.json"),
  JSON.stringify({ count: docCount }),
);

console.log(
  "Done! Indexes saved to inverted_index.json and positional_index.json",
);
