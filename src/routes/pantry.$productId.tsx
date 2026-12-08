import { createFileRoute } from "@tanstack/react-router";
import { ProductView } from "@/components/ekonomka/product-view";

export const Route = createFileRoute("/pantry/$productId")({
  component: function ProductRoute() {
    const { productId } = Route.useParams();
    return <ProductView productId={productId} />;
  },
});
