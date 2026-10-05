import type { InvoiceLine, Product } from "./types";

function searchValue(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("fr-FR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function productNameFromDescription(description: string): string | undefined {
  const name = description.split("|")[0]?.replace(/\s+/g, " ").trim() ?? "";
  if (name.length < 3) return undefined;
  return name.slice(0, 80);
}

export function shouldAutoCreateProduct(line: Pick<InvoiceLine, "productId" | "status" | "normalizedUnit" | "normalizedUnitPriceHT" | "originalDescription" | "feeKind" | "excludedFromValuation">): boolean {
  if (line.productId || line.status === "rejected" || line.status === "failed") return false;
  if (line.excludedFromValuation || (line.feeKind && line.feeKind !== "product")) return false;
  if (!line.normalizedUnit || typeof line.normalizedUnitPriceHT !== "number") return false;
  return Boolean(productNameFromDescription(line.originalDescription));
}

export function createProductFromLine(line: Pick<InvoiceLine, "originalDescription" | "normalizedUnit">, now = new Date()): Product | undefined {
  const name = productNameFromDescription(line.originalDescription);
  if (!name || !line.normalizedUnit) return undefined;
  return {
    id: `product-${crypto.randomUUID()}`,
    name,
    unit: line.normalizedUnit,
    aliases: [searchValue(name)],
    category: "a-classer",
    createdAt: now.toISOString(),
  };
}

export function findCompatibleProduct(name: string, unit: Product["unit"], products: Product[]): Product[] {
  const needle = searchValue(name);
  return products.filter((product) => product.unit === unit && (searchValue(product.name) === needle || product.aliases.some((alias) => searchValue(alias) === needle)));
}
