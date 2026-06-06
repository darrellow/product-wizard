/** Convert a product name into a DNS/folder-safe slug. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Ensure a slug is unique against a set of taken slugs by appending -2, -3, … */
export function uniqueSlug(base: string, taken: Set<string>): string {
  let slug = base || "product";
  let n = 2;
  while (taken.has(slug)) {
    slug = `${base}-${n++}`;
  }
  return slug;
}
