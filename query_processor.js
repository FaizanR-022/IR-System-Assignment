import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Load indexes from disk
function loadIndexes() {
  let invertedIndex = JSON.parse(
    readFileSync(join(__dirname, "inverted_index.json"), "utf8"),
  );
  let positionalIndex = JSON.parse(
    readFileSync(join(__dirname, "positional_index.json"), "utf8"),
  );
  let { count } = JSON.parse(
    readFileSync(join(__dirname, "doc_count.json"), "utf8"),
  );
  return { invertedIndex, positionalIndex, totalDocs: count };
}

// Simple stem function (same as in build_index.js)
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

// Get posting list for a term (returns sorted array of doc IDs)
function getPosting(term, invertedIndex) {
  let stemmed = stem(term.toLowerCase());
  return invertedIndex[stemmed] || [];
}

// All doc IDs (for NOT operations)
function allDocs(totalDocs) {
  let docs = [];
  for (let i = 0; i < totalDocs; i++) docs.push(i);
  return docs;
}

// Set operations
function andOp(a, b) {
  let result = [];
  let i = 0,
    j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      result.push(a[i]);
      i++;
      j++;
    } else if (a[i] < b[j]) i++;
    else j++;
  }
  return result;
}

function orOp(a, b) {
  let result = [];
  let i = 0,
    j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      result.push(a[i]);
      i++;
      j++;
    } else if (a[i] < b[j]) {
      result.push(a[i]);
      i++;
    } else {
      result.push(b[j]);
      j++;
    }
  }
  while (i < a.length) result.push(a[i++]);
  while (j < b.length) result.push(b[j++]);
  return result;
}

function notOp(a, totalDocs) {
  let all = allDocs(totalDocs);
  let aSet = new Set(a);
  return all.filter((d) => !aSet.has(d));
}

// Proximity query: find docs where t1 and t2 appear within k positions of each other
function proximityQuery(t1, t2, k, invertedIndex, positionalIndex) {
  let stemT1 = stem(t1.toLowerCase());
  let stemT2 = stem(t2.toLowerCase());

  let posT1 = positionalIndex[stemT1] || {};
  let posT2 = positionalIndex[stemT2] || {};

  // find docs that have both terms
  let commonDocs = andOp(
    Object.keys(posT1)
      .map(Number)
      .sort((a, b) => a - b),
    Object.keys(posT2)
      .map(Number)
      .sort((a, b) => a - b),
  );

  let result = [];
  for (let docId of commonDocs) {
    let positions1 = posT1[docId];
    let positions2 = posT2[docId];

    // check if any pair is within k positions
    let found = false;
    for (let p1 of positions1) {
      for (let p2 of positions2) {
        if (Math.abs(p1 - p2) <= k) {
          found = true;
          break;
        }
      }
      if (found) break;
    }
    if (found) result.push(docId);
  }
  return result;
}

// Main Query Parser
function processQuery(query, invertedIndex, positionalIndex, totalDocs) {
  query = query.trim();

  // Proximity query: "word1 word2 /k"
  let proxMatch = query.match(/^(\w+)\s+(\w+)\s*\/(\d+)$/i);
  if (proxMatch) {
    let [, t1, t2, k] = proxMatch;
    return proximityQuery(t1, t2, parseInt(k), invertedIndex, positionalIndex);
  }

  // NOT (t1 AND t2) or NOT (t1 OR t2)
  let notGroupMatch = query.match(/^NOT\s*\((.+)\)$/i);
  if (notGroupMatch) {
    let inner = processQuery(
      notGroupMatch[1],
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    return notOp(inner, totalDocs);
  }

  // t1 AND (t2 OR t3) or t1 AND (t2 AND t3)
  let andGroupMatch = query.match(/^(\w+)\s+AND\s+\((.+)\)$/i);
  if (andGroupMatch) {
    let left = getPosting(andGroupMatch[1], invertedIndex);
    let right = processQuery(
      andGroupMatch[2],
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    return andOp(left, right);
  }

  // t1 OR (t2 OR t3) etc
  let orGroupMatch = query.match(/^(\w+)\s+OR\s+\((.+)\)$/i);
  if (orGroupMatch) {
    let left = getPosting(orGroupMatch[1], invertedIndex);
    let right = processQuery(
      orGroupMatch[2],
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    return orOp(left, right);
  }

  // t1 AND t2
  let andMatch = query.match(/^(.+?)\s+AND\s+(.+)$/i);
  if (andMatch) {
    let left = processQuery(
      andMatch[1].trim(),
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    let right = processQuery(
      andMatch[2].trim(),
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    return andOp(left, right);
  }

  // t1 OR t2
  let orMatch = query.match(/^(.+?)\s+OR\s+(.+)$/i);
  if (orMatch) {
    let left = processQuery(
      orMatch[1].trim(),
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    let right = processQuery(
      orMatch[2].trim(),
      invertedIndex,
      positionalIndex,
      totalDocs,
    );
    return orOp(left, right);
  }

  // NOT term
  let notMatch = query.match(/^NOT\s+(\w+)$/i);
  if (notMatch) {
    let posting = getPosting(notMatch[1], invertedIndex);
    return notOp(posting, totalDocs);
  }

  // Single term
  return getPosting(query, invertedIndex);
}

export default { loadIndexes, processQuery, stem };
