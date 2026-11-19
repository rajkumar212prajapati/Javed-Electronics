export function normalizeEanNumbers(
  eanList?: string[] | null,
  fallbackBarcode?: string | null
): string[] {
  const combined: string[] = [];
  if (Array.isArray(eanList)) {
    combined.push(...eanList);
  }
  if (fallbackBarcode && fallbackBarcode.trim()) {
    combined.push(fallbackBarcode);
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of combined) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }

  return result;
}

export function getProductEans(
  product?: { barcode?: string | null; eanNumbers?: string[] | null } | null
): string[] {
  if (!product) return [];
  return normalizeEanNumbers(product.eanNumbers, product.barcode);
}

export function matchesProductEan(
  product: { barcode?: string | null; eanNumbers?: string[] | null } | null | undefined,
  code: string
): boolean {
  const cleanCode = code.trim().toLowerCase();
  if (!cleanCode || !product) return false;
  return getProductEans(product).some((ean) => ean.toLowerCase() === cleanCode);
}
