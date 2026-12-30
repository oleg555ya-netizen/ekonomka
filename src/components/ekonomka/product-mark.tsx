import { productArtKey } from "@/lib/ekonomka/product-art";
import type { Product } from "@/lib/ekonomka/types";

export function ProductMark({ product, name }: { product: Pick<Product, "id" | "name" | "catalogId" | "categoryId">; name: string }) {
  const kind = productArtKey(product, name);
  return (
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-scan">
      <img src={`/stock-art/${kind}.jpg`} alt="" className="size-11 object-contain" />
    </span>
  );
}
