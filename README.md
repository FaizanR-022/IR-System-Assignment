# CS4051 - Information Retrieval - Assignment 1 - Faizan Raza (23k-0834)

## Boolean IR System

### Setup

1. Put all 56 speech files inside the `speeches/` folder
2. Make sure `Stopword-List.txt` is in the same directory as the scripts

### Step 1 - Build Indexes

```
node build_index.js
```

This reads all speeches, preprocesses them, and saves:

- `inverted_index.json` - term -> list of doc IDs
- `positional_index.json` - term -> doc ID -> list of positions
- `doc_count.json` - total number of documents

### Step 2 - Run the Web Server

```
node server.js
```

Then open your browser at: http://localhost:3000

### Files

- `build_index.js` - preprocessing + index construction
- `query_processor.js` - Boolean and proximity query logic
- `server.js` - HTTP server
- `index.html` - frontend GUI
