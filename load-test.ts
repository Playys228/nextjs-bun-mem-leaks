// Run with: bun run load-test.ts
// Generates 25,000 unique {brandSlug, slug} pairs and hits the Next.js server

const TOTAL = 25_000;
const BATCH_SIZE = 100;
const BASE_URL = "http://localhost:3000";

// Generate unique slugs
const products = Array.from({ length: TOTAL }, (_, i) => ({
  brandSlug: `brand-${Math.floor(i / 100)}`,
  slug: `product-${i}`,
}));

const startTime = Date.now();
let totalFetched = 0;
let errors = 0;

for (let i = 0; i < products.length; i += BATCH_SIZE) {
  const batch = products.slice(i, i + BATCH_SIZE);
  const batchNum = Math.floor(i / BATCH_SIZE) + 1;

  const results = await Promise.allSettled(
    batch.map((p) =>
      fetch(`${BASE_URL}/products/${p.brandSlug}/${p.slug}`)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.text();
        })
    )
  );

  const fulfilled = results.filter((r) => r.status === "fulfilled").length;
  const rejected = results.filter((r) => r.status === "rejected").length;
  totalFetched += fulfilled;
  errors += rejected;

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `[batch ${batchNum}/${Math.ceil(TOTAL / BATCH_SIZE)}] ` +
      `OK: ${fulfilled}, FAIL: ${rejected}, ` +
      `Total: ${totalFetched}/${TOTAL}, Errors: ${errors}, ` +
      `Elapsed: ${elapsed}s`
  );

  // If too many failures in a row, the server is likely dead
  if (rejected === BATCH_SIZE) {
    console.error(
      "Entire batch failed — server is likely unresponsive. Stopping."
    );
    break;
  }
}

console.log(
  `\nDone. ${totalFetched} OK, ${errors} errors out of ${TOTAL} total.`
);
