// Run with: bun run mock-api.ts
// Returns deterministic but unique ~10-30 KB JSON per {brandSlug, slug} combo

const generateProduct = (brandSlug: string, slug: string) => {
  const id = `${brandSlug}-${slug}`;
  return {
    id,
    title: `Product ${slug} by ${brandSlug}`,
    description: "A".repeat(5000 + (slug.charCodeAt(0) % 20) * 1000), // 5-25 KB string
    price: Math.round(Math.random() * 100000),
    brand: { name: brandSlug, slug: brandSlug },
    images: Array.from(
      { length: 5 },
      (_, i) => `https://example.com/${id}/img${i}.jpg`
    ),
    specs: Array.from({ length: 15 }, (_, i) => ({
      label: `Spec ${i}`,
      value: `Value ${i} for ${id}`,
    })),
    variants: Array.from({ length: 3 }, (_, i) => ({
      id: `${id}-v${i}`,
      name: `Variant ${i}`,
      price: Math.round(Math.random() * 50000),
      isActive: true,
      properties: Array.from({ length: 5 }, (_, j) => ({
        name: `Prop ${j}`,
        value: `Val ${j}`,
      })),
    })),
  };
};

Bun.serve({
  port: 4000,
  fetch(req) {
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    // /products/:brandSlug/:slug
    if (parts[0] === "products" && parts.length === 3) {
      return Response.json(generateProduct(parts[1], parts[2]));
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log("Mock API running on http://localhost:4000");
