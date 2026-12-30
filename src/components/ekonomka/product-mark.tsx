import type { ReactNode } from "react";
import { productArtKey, type ProductArtKey } from "@/lib/ekonomka/product-art";
import type { Product } from "@/lib/ekonomka/types";

function Frame({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 44 44" className="size-9" aria-hidden>
      {children}
    </svg>
  );
}

function Art({ kind }: { kind: ProductArtKey }) {
  switch (kind) {
    case "eggs":
      return (
        <Frame>
          <ellipse cx="16" cy="24" rx="7" ry="9" fill="#fff4d6" stroke="#8a6a3a" strokeWidth="1.4" />
          <ellipse cx="27" cy="22" rx="7.5" ry="9.5" fill="#ffe9b0" stroke="#8a6a3a" strokeWidth="1.4" />
          <ellipse cx="22" cy="28" rx="6.5" ry="8" fill="#fff8e4" stroke="#8a6a3a" strokeWidth="1.4" />
        </Frame>
      );
    case "cereal":
    case "oats":
      return (
        <Frame>
          <path d="M10 22h24c0 8-5 13-12 13s-12-5-12-13z" fill="#c4893e" />
          <ellipse cx="22" cy="22" rx="12" ry="4" fill="#f0d7a4" />
          <circle cx="17" cy="20" r="1.6" fill="#c4a15a" />
          <circle cx="22" cy="19" r="1.6" fill="#b08948" />
          <circle cx="27" cy="20.5" r="1.6" fill="#c4a15a" />
          <circle cx="20" cy="22.5" r="1.4" fill="#a67c3d" />
          <circle cx="25" cy="22" r="1.4" fill="#c4a15a" />
        </Frame>
      );
    case "apples":
      return (
        <Frame>
          <circle cx="16" cy="25" r="8" fill="#c43b34" />
          <circle cx="27" cy="24" r="8.5" fill="#d94a3c" />
          <path d="M16 17c1-3 3-4 4-4" stroke="#3f7a45" strokeWidth="1.4" fill="none" />
          <path d="M27 16c1-3 3-4 4-3" stroke="#3f7a45" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "banana":
      return (
        <Frame>
          <path d="M12 28c6 8 20 6 22-4-6 3-14 2-18-4-2 3-3 6-4 8z" fill="#e0b423" />
          <path d="M14 26c5 6 16 5 18-2" stroke="#8a6a12" strokeWidth="1.3" fill="none" />
        </Frame>
      );
    case "milk":
      return (
        <Frame>
          <path d="M16 12h12l2 6v16H14V18z" fill="#f7fbff" stroke="#8aa4b5" strokeWidth="1.2" />
          <path d="M16 12h12l-2 4H18z" fill="#d7e7f2" />
          <rect x="18" y="22" width="8" height="6" rx="1" fill="#7eb0c9" />
        </Frame>
      );
    case "yogurt":
      return (
        <Frame>
          <path d="M14 16h16l-1.5 18h-13z" fill="#f4f7fb" stroke="#9aafc0" strokeWidth="1.2" />
          <ellipse cx="22" cy="16" rx="8" ry="3" fill="#e7eef5" />
          <path d="M16 22h12" stroke="#d9a15a" strokeWidth="2" />
        </Frame>
      );
    case "cheese":
      return (
        <Frame>
          <path d="M10 28 22 12l12 16z" fill="#efc85a" />
          <circle cx="20" cy="24" r="1.6" fill="#d7a83a" />
          <circle cx="26" cy="26" r="1.3" fill="#d7a83a" />
        </Frame>
      );
    case "butter":
      return (
        <Frame>
          <rect x="11" y="18" width="22" height="12" rx="2" fill="#f0d56a" />
          <rect x="13" y="16" width="18" height="4" rx="1" fill="#f7e59a" />
        </Frame>
      );
    case "bread":
    case "bakery":
      return (
        <Frame>
          <ellipse cx="22" cy="24" rx="13" ry="9" fill="#d9a15a" />
          <path d="M12 22c4-6 16-6 20 0" stroke="#c4893e" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "croissant":
      return (
        <Frame>
          <path d="M10 26c4-10 20-10 24 0-6-2-18-2-24 0z" fill="#d9a15a" />
          <path d="M14 24c3-5 13-5 16 0" stroke="#c4893e" strokeWidth="1.2" fill="none" />
        </Frame>
      );
    case "potato":
      return (
        <Frame>
          <ellipse cx="22" cy="23" rx="11" ry="8" fill="#c4a06a" />
          <circle cx="18" cy="21" r="1" fill="#a7844e" />
          <circle cx="25" cy="25" r="1" fill="#a7844e" />
        </Frame>
      );
    case "carrot":
      return (
        <Frame>
          <path d="M20 14h4l3 20-5 4-5-4z" fill="#e07a2f" />
          <path d="M22 14c0-4 3-6 5-6" stroke="#3f7a45" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "onion":
      return (
        <Frame>
          <ellipse cx="22" cy="25" rx="9" ry="10" fill="#e8d7b0" />
          <path d="M22 15c0-4 2-6 2-6" stroke="#8aa36a" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "tomato":
      return (
        <Frame>
          <circle cx="22" cy="24" r="10" fill="#d4534a" />
          <path d="M18 15h8l-2 3h-4z" fill="#3f7a45" />
        </Frame>
      );
    case "cucumber":
      return (
        <Frame>
          <rect x="12" y="18" width="20" height="10" rx="5" fill="#5f9a55" />
          <circle cx="18" cy="23" r="1" fill="#d7efc8" />
          <circle cx="24" cy="22" r="1" fill="#d7efc8" />
        </Frame>
      );
    case "cabbage":
    case "lettuce":
      return (
        <Frame>
          <circle cx="22" cy="24" r="11" fill="#7eae62" />
          <circle cx="22" cy="24" r="6" fill="#a8cc86" />
        </Frame>
      );
    case "pepper":
      return (
        <Frame>
          <path d="M16 18h12c2 8-1 14-6 16s-8-8-6-16z" fill="#d4534a" />
          <path d="M22 18c0-4 2-6 3-6" stroke="#3f7a45" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "garlic":
      return (
        <Frame>
          <ellipse cx="22" cy="25" rx="8" ry="10" fill="#f3efe4" stroke="#c4b49a" strokeWidth="1.2" />
          <path d="M22 15v4" stroke="#8aa36a" strokeWidth="1.4" />
        </Frame>
      );
    case "beet":
      return (
        <Frame>
          <circle cx="22" cy="25" r="9" fill="#8d2f4a" />
          <path d="M22 16c0-4 3-6 4-5" stroke="#3f7a45" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "orange":
      return (
        <Frame>
          <circle cx="22" cy="24" r="10" fill="#e08a2f" />
          <path d="M22 14c1-3 3-4 4-3" stroke="#3f7a45" strokeWidth="1.3" fill="none" />
        </Frame>
      );
    case "lemon":
      return (
        <Frame>
          <ellipse cx="22" cy="24" rx="11" ry="8" fill="#e2c14a" />
        </Frame>
      );
    case "grape":
      return (
        <Frame>
          <circle cx="18" cy="20" r="4" fill="#6b4c9a" />
          <circle cx="26" cy="20" r="4" fill="#7a58a8" />
          <circle cx="22" cy="26" r="4" fill="#6b4c9a" />
          <circle cx="16" cy="27" r="3.5" fill="#7a58a8" />
          <circle cx="28" cy="27" r="3.5" fill="#6b4c9a" />
        </Frame>
      );
    case "pear":
      return (
        <Frame>
          <path d="M22 12c3 0 4 4 3 7 5 2 7 8 4 12s-10 4-13 0 0-10 4-12c-1-3 0-7 2-7z" fill="#c5c85a" />
        </Frame>
      );
    case "strawberry":
      return (
        <Frame>
          <path d="M22 34c-8-6-10-14-6-18 2 2 4 2 6 2s4 0 6-2c4 4 2 12-6 18z" fill="#d4534a" />
          <path d="M16 16h12l-2 3h-8z" fill="#3f7a45" />
        </Frame>
      );
    case "avocado":
      return (
        <Frame>
          <ellipse cx="22" cy="24" rx="9" ry="12" fill="#6f9a45" />
          <ellipse cx="22" cy="25" rx="4" ry="5" fill="#c4a15a" />
        </Frame>
      );
    case "mushroom":
      return (
        <Frame>
          <path d="M12 22c0-7 20-7 20 0H12z" fill="#d9c4a0" />
          <rect x="19" y="22" width="6" height="10" rx="2" fill="#f3efe4" />
        </Frame>
      );
    case "chicken":
      return (
        <Frame>
          <ellipse cx="24" cy="22" rx="10" ry="7" fill="#e2b07a" />
          <path d="M14 26c-2 4 0 8 4 8" stroke="#c4893e" strokeWidth="2" fill="none" />
        </Frame>
      );
    case "beef":
    case "meat":
      return (
        <Frame>
          <ellipse cx="22" cy="23" rx="12" ry="8" fill="#c45a4a" />
          <ellipse cx="22" cy="23" rx="6" ry="3.5" fill="#e8a090" />
        </Frame>
      );
    case "sausage":
      return (
        <Frame>
          <rect x="10" y="18" width="24" height="9" rx="4.5" fill="#c46a4a" />
        </Frame>
      );
    case "fish":
      return (
        <Frame>
          <ellipse cx="20" cy="23" rx="11" ry="6" fill="#6a9bb5" />
          <path d="M30 23l6-5v10z" fill="#6a9bb5" />
          <circle cx="14" cy="22" r="1.2" fill="#16324f" />
        </Frame>
      );
    case "shrimp":
      return (
        <Frame>
          <path d="M14 26c2-10 16-12 18-4-6 0-10 2-12 8-3-1-5-2-6-4z" fill="#e08a7a" />
        </Frame>
      );
    case "rice":
      return (
        <Frame>
          <path d="M12 20h20l-2 14H14z" fill="#f4efe4" stroke="#c4b49a" strokeWidth="1.2" />
          <path d="M12 20c2-4 18-4 20 0" fill="#efe6d4" />
        </Frame>
      );
    case "pasta":
      return (
        <Frame>
          <path d="M14 14c2 8 2 16 0 20" stroke="#e2c14a" strokeWidth="2" fill="none" />
          <path d="M20 13c2 8 2 17 0 21" stroke="#d9b43a" strokeWidth="2" fill="none" />
          <path d="M26 14c2 8 2 16 0 20" stroke="#e2c14a" strokeWidth="2" fill="none" />
          <path d="M31 15c1 7 1 15 0 19" stroke="#d9b43a" strokeWidth="2" fill="none" />
        </Frame>
      );
    case "flour":
    case "sugar":
      return (
        <Frame>
          <path d="M13 16h18l-2 18H15z" fill="#f7f1e4" stroke="#c4b49a" strokeWidth="1.2" />
          <rect x="17" y="20" width="10" height="6" rx="1" fill="#e8d7b0" />
        </Frame>
      );
    case "oil":
      return (
        <Frame>
          <rect x="17" y="16" width="10" height="18" rx="2" fill="#d7c45a" />
          <rect x="19" y="12" width="6" height="5" rx="1" fill="#8aa36a" />
        </Frame>
      );
    case "beans":
      return (
        <Frame>
          <ellipse cx="17" cy="22" rx="5" ry="7" fill="#8d5a3a" />
          <ellipse cx="27" cy="24" rx="5" ry="7" fill="#a56b45" />
        </Frame>
      );
    case "honey":
      return (
        <Frame>
          <path d="M15 18h14l-1 16H16z" fill="#e0a83a" />
          <rect x="18" y="14" width="8" height="5" rx="1" fill="#c4893e" />
        </Frame>
      );
    case "tea":
      return (
        <Frame>
          <path d="M13 18h16v10c0 4-3 7-8 7s-8-3-8-7z" fill="#f4efe4" stroke="#8aa4b5" strokeWidth="1.2" />
          <path d="M29 21h4c0 4-2 6-4 6" stroke="#8aa4b5" strokeWidth="1.2" fill="none" />
        </Frame>
      );
    case "coffee":
      return (
        <Frame>
          <path d="M13 18h16v10c0 4-3 7-8 7s-8-3-8-7z" fill="#6b4632" />
          <path d="M29 21h4c0 4-2 6-4 6" stroke="#6b4632" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "water":
    case "drinks":
      return (
        <Frame>
          <path d="M17 12h10l2 6v16H15V18z" fill="#d7eef7" stroke="#6a9bb5" strokeWidth="1.2" />
        </Frame>
      );
    case "juice":
      return (
        <Frame>
          <path d="M17 12h10l2 6v16H15V18z" fill="#f0b45a" stroke="#c4893e" strokeWidth="1.2" />
        </Frame>
      );
    case "chocolate":
      return (
        <Frame>
          <rect x="12" y="16" width="20" height="14" rx="2" fill="#6b4632" />
          <path d="M12 23h20M22 16v14" stroke="#8a6248" strokeWidth="1.2" />
        </Frame>
      );
    case "cookie":
      return (
        <Frame>
          <circle cx="22" cy="23" r="10" fill="#d9a15a" />
          <circle cx="18" cy="21" r="1.3" fill="#6b4632" />
          <circle cx="25" cy="20" r="1.3" fill="#6b4632" />
          <circle cx="23" cy="27" r="1.3" fill="#6b4632" />
        </Frame>
      );
    case "chips":
      return (
        <Frame>
          <path d="M14 16h16l-2 18H16z" fill="#e2c14a" />
          <path d="M16 22h12" stroke="#c4a03a" strokeWidth="1.4" />
        </Frame>
      );
    case "nuts":
      return (
        <Frame>
          <ellipse cx="17" cy="23" rx="5" ry="7" fill="#c4a06a" />
          <ellipse cx="27" cy="23" rx="5" ry="7" fill="#b08948" />
        </Frame>
      );
    case "icecream":
      return (
        <Frame>
          <circle cx="22" cy="18" r="7" fill="#f0b4c4" />
          <path d="M16 20 22 34l6-14z" fill="#d9a15a" />
        </Frame>
      );
    case "pizza":
      return (
        <Frame>
          <path d="M22 10 34 32H10z" fill="#e2c14a" />
          <circle cx="20" cy="24" r="1.6" fill="#d4534a" />
          <circle cx="25" cy="27" r="1.6" fill="#d4534a" />
        </Frame>
      );
    case "fries":
      return (
        <Frame>
          <path d="M14 20h16l-2 14H16z" fill="#d4534a" />
          <rect x="16" y="12" width="3" height="12" rx="1" fill="#e2c14a" />
          <rect x="21" y="10" width="3" height="14" rx="1" fill="#d9b43a" />
          <rect x="26" y="13" width="3" height="11" rx="1" fill="#e2c14a" />
        </Frame>
      );
    case "detergent":
      return (
        <Frame>
          <rect x="14" y="16" width="16" height="18" rx="2" fill="#7eb0c9" />
          <rect x="18" y="12" width="8" height="5" rx="1" fill="#5f8f8c" />
        </Frame>
      );
    case "soap":
      return (
        <Frame>
          <rect x="12" y="18" width="20" height="12" rx="4" fill="#f0d0c4" />
        </Frame>
      );
    case "paper":
      return (
        <Frame>
          <rect x="14" y="12" width="16" height="22" rx="2" fill="#f7f1e4" stroke="#c4b49a" strokeWidth="1.2" />
          <path d="M18 18h8M18 23h8M18 28h6" stroke="#c4b49a" strokeWidth="1.2" />
        </Frame>
      );
    case "toothpaste":
      return (
        <Frame>
          <rect x="12" y="18" width="20" height="10" rx="3" fill="#7eb0c9" />
          <rect x="30" y="20" width="4" height="6" rx="1" fill="#f7f1e4" />
        </Frame>
      );
    case "petfood":
    case "pets":
      return (
        <Frame>
          <ellipse cx="22" cy="26" rx="10" ry="7" fill="#c4a06a" />
          <circle cx="16" cy="16" r="3" fill="#8d5a3a" />
          <circle cx="22" cy="14" r="3" fill="#8d5a3a" />
          <circle cx="28" cy="16" r="3" fill="#8d5a3a" />
        </Frame>
      );
    case "produce":
      return (
        <Frame>
          <circle cx="17" cy="25" r="7" fill="#d4534a" />
          <circle cx="27" cy="23" r="8" fill="#7eae62" />
        </Frame>
      );
    case "dairy":
      return (
        <Frame>
          <path d="M16 12h12l2 6v16H14V18z" fill="#f7fbff" stroke="#8aa4b5" strokeWidth="1.2" />
        </Frame>
      );
    case "pantry":
    case "canned":
    case "groceries":
      return (
        <Frame>
          <path d="M13 16h18l-2 18H15z" fill="#e8d7b0" stroke="#c4b49a" strokeWidth="1.2" />
        </Frame>
      );
    case "snacks":
      return (
        <Frame>
          <circle cx="22" cy="23" r="10" fill="#d9a15a" />
        </Frame>
      );
    case "frozen":
      return (
        <Frame>
          <rect x="12" y="14" width="20" height="18" rx="3" fill="#d7eef7" stroke="#6a9bb5" strokeWidth="1.2" />
          <path d="M22 18v10M17 23h10" stroke="#6a9bb5" strokeWidth="1.4" />
        </Frame>
      );
    case "diet":
    case "family":
      return (
        <Frame>
          <circle cx="22" cy="22" r="9" fill="#f0d0c4" />
        </Frame>
      );
    case "home":
      return (
        <Frame>
          <path d="M10 22 22 12l12 10v12H10z" fill="#7eb0c9" />
        </Frame>
      );
    case "care":
      return (
        <Frame>
          <rect x="16" y="12" width="12" height="22" rx="4" fill="#f0d0c4" />
        </Frame>
      );
    case "pharmacy":
      return (
        <Frame>
          <rect x="12" y="18" width="20" height="10" rx="5" fill="#d4534a" />
          <path d="M22 20v6M19 23h6" stroke="#fffaf1" strokeWidth="1.6" />
        </Frame>
      );
    case "clothing":
      return (
        <Frame>
          <path d="M14 16h16l3 6-4 2v12H15V24l-4-2z" fill="#7eb0c9" />
        </Frame>
      );
    case "housewares":
      return (
        <Frame>
          <ellipse cx="22" cy="24" rx="12" ry="6" fill="#e8d7b0" />
          <ellipse cx="22" cy="22" rx="8" ry="3" fill="#f7f1e4" />
        </Frame>
      );
    case "electronics":
      return (
        <Frame>
          <rect x="16" y="12" width="12" height="20" rx="2" fill="#5f8f8c" />
          <rect x="19" y="16" width="6" height="8" rx="1" fill="#d7eef7" />
        </Frame>
      );
    default:
      return (
        <Frame>
          <path d="M13 16h18l-2 18H15z" fill="#e8d7b0" stroke="#c4b49a" strokeWidth="1.2" />
        </Frame>
      );
  }
}

export function ProductMark({ product, name }: { product: Pick<Product, "id" | "name" | "catalogId" | "categoryId">; name: string }) {
  const kind = productArtKey(product, name);
  return (
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary-soft text-ink">
      <Art kind={kind} />
    </span>
  );
}
