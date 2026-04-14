// Every request fetches unique JSON (~5-50 KB) from the mock API.
// No React cache() wrapper — keeps the repro minimal.

interface Props {
  params: Promise<{ brandSlug: string; slug: string }>;
}

export default async function ProductPage({ params }: Props) {
  const { brandSlug, slug } = await params;

  const res = await fetch(
    `http://localhost:4000/products/${brandSlug}/${slug}`,
    { cache: "no-store" }
  );
  const product = await res.json(); // ~5-50 KB per product

  return (
    <div>
      <h1>{product.title}</h1>
      <p>{product.description}</p>
      <ul>
        {product.specs?.map(
          (s: { label: string; value: string }, i: number) => (
            <li key={i}>
              {s.label}: {s.value}
            </li>
          )
        )}
      </ul>
    </div>
  );
}
