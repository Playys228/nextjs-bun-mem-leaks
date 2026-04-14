# Bun + Next.js SSR Memory Leak Reproduction

Minimal reproduction of a memory leak in Next.js SSR under `bun --bun next start`. JSC's garbage collector fails to reclaim heap after concurrent requests with unique URLs, leading to a SIGTRAP crash within ~100-700 requests.

## Environment

| Component   | Version                                    |
| ----------- | ------------------------------------------ |
| **Bun**     | 1.3.13 (also reproduced on 1.3.12, 1.3.11) |
| **Next.js** | 16.2.3                                     |
| **React**   | 19.2.5                                     |
| **OS**      | Linux (tested on Arch Linux, kernel 6.19.9-zen1-1-zen, x86_64, 32 GB RAM) |

## Steps to reproduce

### 1. Install dependencies

```bash
bun install
```

### 2. Build the Next.js app

```bash
bun --bun next build
```

### 3. Start the mock API server (Terminal 1)

```bash
bun run mock-api
```

### 4. Start the Next.js server with Bun runtime (Terminal 2)

```bash
bun --bun next start -H 127.0.0.1 -p 3000
```

### 5. Run the load test (Terminal 3)

```bash
bun run load-test
```

### 6. (Optional) Monitor memory (Terminal 4)

```bash
while true; do
  PID=$(pgrep -f "next start" | head -1)
  [ -z "$PID" ] && echo "Process dead" && break
  RSS=$(ps -o rss= -p "$PID" | awk '{printf "%.0f", $1/1024}')
  echo "$(date +%H:%M:%S) PID=$PID RSS=${RSS}MB"
  sleep 2
done
```

## What happens

After ~100-700 requests (1-7 batches of 100):

1. RSS jumps to ~377 MB, heap to ~204 MB after the first batch
2. `Bun.gc(true)` frees **0 bytes** — heap stays frozen at exactly 786,130,199 bytes
3. Server stops accepting connections — load test gets `ECONNRESET` on all requests
4. Process is killed with **SIGTRAP**:
   ```
   error: Failed to run "next" due to signal SIGTRAP
   error: script "start" was terminated by signal SIGTRAP (Trace or breakpoint trap)
   ```

### Memory progression (from real-world test)

| Elapsed (s) | RSS (MB) | Heap (MB) | Batch # |
| ----------- | -------- | --------- | ------- |
| 7           | 345      | 125       | 1       |
| 13          | 595      | 242       | 2       |
| 20          | 356      | 203       | 3       |
| 26          | 355      | 211       | 4       |
| 32          | 348      | 204       | 5       |
| 69          | 343      | 139       | 6       |
| 78          | 568      | 241       | 7       |

Batch 6 took 37 seconds (vs 6-7s for earlier batches) — the server was already struggling. Crashed with SIGTRAP shortly after batch 7.

## Expected behavior

The same application under **Node.js** (`node node_modules/.bin/next start`) handles the identical 25,000-request load test without crashing:

- V8's mark-compact GC reclaims memory between batches
- No SIGTRAP, no ECONNRESET, all 25,000 requests complete
- RSS stabilizes and does not grow unboundedly

## Analysis

Each SSR request creates:

1. A `fetch()` call with `cache: 'no-store'` — unique URL, ~5-50 KB JSON response body
2. `Response.text()` → `JSON.parse()` of the response
3. React Server Component render tree (JSX elements, props, closures)
4. RSC serialization + HTML streaming of the result

Each product URL is unique — **no fetch cache hits, no deduplication**. Every request allocates fresh objects.

### Why V8 handles this but JSC doesn't

Under Node.js (V8), the generational GC with mark-compact reclaims these between requests because V8 compacts the old generation heap, eliminating fragmentation.

Under Bun (JSC), the Riptide collector does not compact memory. The `Bun.gc(true)` reporting **0 bytes freed** strongly suggests references are being held in Bun's internals, not in user code.

## Key observations

- The issue does **not** occur with `node next start` — only with `bun --bun next start`
- `cacheMaxMemorySize: 25 * 1024 * 1024` in `next.config.ts` does not help
- The issue is triggered by **many unique URLs** — repeated cache hits on fewer URLs do not exhibit this
- The crash is deterministic and happens within the first ~1000 requests
