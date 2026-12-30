import type { ReactNode } from "react";
import { productArtKey, type ProductArtKey } from "@/lib/ekonomka/product-art";
import type { Product } from "@/lib/ekonomka/types";

function Frame({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 44 44" className="size-11" aria-hidden>
      <rect width="44" height="44" rx="12" fill={bg} />
      {children}
    </svg>
  );
}

function Art({ kind }: { kind: ProductArtKey }) {
  switch (kind) {
    case "eggs":
      return (
        <Frame bg="#fff1c2">
          <ellipse cx="15" cy="24" rx="8.2" ry="11" fill="#f6d56a" />
          <ellipse cx="29" cy="22" rx="8.6" ry="11.4" fill="#ffe08a" />
          <ellipse cx="22" cy="29" rx="8" ry="10.2" fill="#fff4c4" />
          <ellipse cx="13" cy="20" rx="2.2" ry="3.2" fill="#fff8e0" />
          <ellipse cx="27" cy="17.5" rx="2.4" ry="3.4" fill="#fffbe8" />
          <ellipse cx="20" cy="25" rx="2" ry="2.8" fill="#fff8dc" />
        </Frame>
      );
    case "cereal":
      return (
        <Frame bg="#ffe7b0">
          <ellipse cx="22" cy="30" rx="16" ry="8" fill="#f4f7fb" />
          <path d="M6 24c1 10 7 15 16 15s15-5 16-15c-4 3-10 5-16 5s-12-2-16-5z" fill="#ffffff" />
          <ellipse cx="22" cy="23" rx="15" ry="6" fill="#fffdf8" />
          <ellipse cx="14" cy="20" rx="4.2" ry="2.6" fill="#f0b429" transform="rotate(-20 14 20)" />
          <ellipse cx="21" cy="17.5" rx="4.4" ry="2.7" fill="#f5c542" transform="rotate(12 21 17.5)" />
          <ellipse cx="29" cy="20" rx="4.2" ry="2.6" fill="#e8a317" transform="rotate(24 29 20)" />
          <ellipse cx="17" cy="23.5" rx="4" ry="2.4" fill="#f6c84a" transform="rotate(-8 17 23.5)" />
          <ellipse cx="25" cy="23" rx="4.1" ry="2.5" fill="#efb52a" transform="rotate(16 25 23)" />
          <ellipse cx="22" cy="21" rx="3.6" ry="2.2" fill="#ffd56a" />
        </Frame>
      );
    case "oats":
      return (
        <Frame bg="#f3e2b8">
          <ellipse cx="22" cy="30" rx="16" ry="8" fill="#f7f1e4" />
          <path d="M6 24c1 10 7 15 16 15s15-5 16-15c-4 3-10 5-16 5s-12-2-16-5z" fill="#fffaf1" />
          <ellipse cx="22" cy="23" rx="15" ry="6" fill="#f6efe0" />
          <ellipse cx="15" cy="21" rx="4" ry="2.2" fill="#d8b56a" transform="rotate(-18 15 21)" />
          <ellipse cx="22" cy="18.5" rx="4.2" ry="2.3" fill="#c9a15a" />
          <ellipse cx="29" cy="21" rx="4" ry="2.2" fill="#e0c07a" transform="rotate(18 29 21)" />
          <ellipse cx="19" cy="24" rx="3.6" ry="2" fill="#d2ae62" />
          <ellipse cx="26" cy="24" rx="3.6" ry="2" fill="#c49a4e" />
        </Frame>
      );
    case "apples":
      return (
        <Frame bg="#ffd8d2">
          <circle cx="16" cy="25" r="10" fill="#e23b32" />
          <circle cx="28" cy="24" r="10.5" fill="#f04a3c" />
          <ellipse cx="13" cy="21" rx="2.4" ry="3.2" fill="#ff8a78" />
          <ellipse cx="25" cy="19.5" rx="2.6" ry="3.4" fill="#ff9a88" />
          <path d="M16 15c1.4-4 4-5.5 5.5-5" stroke="#2f7a3a" strokeWidth="2" fill="none" />
          <path d="M28 14c1.4-4 4-5.2 5.4-4.4" stroke="#2f7a3a" strokeWidth="2" fill="none" />
        </Frame>
      );
    case "banana":
      return (
        <Frame bg="#fff3b0">
          <path d="M8 27c7 12 26 10 29-4-8 4-18 3-23-5-3 3-5 6-6 9z" fill="#f5c518" />
          <path d="M11 26c6 8 20 7 23-2" stroke="#d49a08" strokeWidth="1.8" fill="none" />
          <path d="M34 18c2-1 4 0 4 2" stroke="#6b4a12" strokeWidth="2.2" fill="none" />
          <ellipse cx="16" cy="24" rx="3" ry="1.4" fill="#ffe56a" transform="rotate(-28 16 24)" />
        </Frame>
      );
    case "melon":
      return (
        <Frame bg="#ffe0a8">
          <ellipse cx="20" cy="24" rx="13" ry="12" fill="#f0b429" />
          <path d="M20 12c8 2 13 8 13 14 0 7-6 12-13 12" fill="#f6c84a" />
          <path d="M28 16c6 4 10 10 8 18-6-2-10-8-8-18z" fill="#ff9f3a" />
          <ellipse cx="32" cy="26" rx="5" ry="8" fill="#ffb14a" />
          <circle cx="31" cy="23" r="1.1" fill="#8a4a12" />
          <circle cx="33.5" cy="27" r="1.1" fill="#8a4a12" />
          <circle cx="30.5" cy="29" r="1" fill="#8a4a12" />
        </Frame>
      );
    case "milk":
    case "dairy":
      return (
        <Frame bg="#dceef8">
          <path d="M14 8h16l3 8v20H11V16z" fill="#ffffff" stroke="#3d7ea6" strokeWidth="1.6" />
          <path d="M14 8h16l-3 5H17z" fill="#b9d7ea" />
          <rect x="16" y="22" width="12" height="8" rx="1.5" fill="#3d8fbf" />
        </Frame>
      );
    case "yogurt":
      return (
        <Frame bg="#f3e6f8">
          <path d="M12 14h20l-2 22H14z" fill="#ffffff" stroke="#7a5ea8" strokeWidth="1.5" />
          <ellipse cx="22" cy="14" rx="10" ry="3.4" fill="#efe4f8" />
          <path d="M15 22h14" stroke="#e08a3a" strokeWidth="3" />
        </Frame>
      );
    case "cheese":
      return (
        <Frame bg="#ffe9a8">
          <path d="M7 30 22 8l15 22z" fill="#f0c43a" />
          <circle cx="18" cy="24" r="2.2" fill="#d7a01c" />
          <circle cx="26" cy="27" r="1.8" fill="#d7a01c" />
          <circle cx="22" cy="20" r="1.5" fill="#e8b428" />
        </Frame>
      );
    case "butter":
      return (
        <Frame bg="#fff3b8">
          <rect x="8" y="18" width="28" height="16" rx="3" fill="#f0d24a" />
          <rect x="11" y="14" width="22" height="6" rx="2" fill="#f8e27a" />
        </Frame>
      );
    case "bread":
    case "bakery":
      return (
        <Frame bg="#f6dfb8">
          <ellipse cx="22" cy="24" rx="16" ry="11" fill="#d9923e" />
          <path d="M9 22c5-8 21-8 26 0" stroke="#b86e22" strokeWidth="2" fill="none" />
          <ellipse cx="16" cy="22" rx="3" ry="1.4" fill="#f0c27a" />
        </Frame>
      );
    case "croissant":
      return (
        <Frame bg="#f8e0b0">
          <path d="M6 28c5-14 27-14 32 0-8-3-24-3-32 0z" fill="#e0a04a" />
          <path d="M12 26c4-7 16-7 20 0" stroke="#c47a28" strokeWidth="1.8" fill="none" />
        </Frame>
      );
    case "potato":
      return (
        <Frame bg="#f0e0c0">
          <ellipse cx="22" cy="23" rx="14" ry="10" fill="#d2a45a" />
          <circle cx="16" cy="21" r="1.4" fill="#b07e38" />
          <circle cx="26" cy="26" r="1.4" fill="#b07e38" />
          <circle cx="23" cy="19" r="1.1" fill="#b07e38" />
        </Frame>
      );
    case "carrot":
      return (
        <Frame bg="#ffe0c4">
          <path d="M18 10h8l4 24-8 6-8-6z" fill="#f07820" />
          <path d="M22 10c0-5 4-8 7-7" stroke="#2f8a3a" strokeWidth="2.2" fill="none" />
          <path d="M22 10c-1-5-4-7-7-6" stroke="#3f9a48" strokeWidth="2" fill="none" />
        </Frame>
      );
    case "onion":
      return (
        <Frame bg="#f6ead0">
          <ellipse cx="22" cy="26" rx="12" ry="13" fill="#f0d8a0" />
          <path d="M22 13c0-5 3-8 3-8" stroke="#5a9a48" strokeWidth="2" fill="none" />
          <path d="M16 20c4 2 8 2 12 0" stroke="#d4b06a" strokeWidth="1.4" fill="none" />
        </Frame>
      );
    case "tomato":
      return (
        <Frame bg="#ffd4cc">
          <circle cx="22" cy="25" r="13" fill="#e23b32" />
          <ellipse cx="17" cy="20" rx="3" ry="4" fill="#ff7a68" />
          <path d="M16 13h12l-3 4h-6z" fill="#2f8a3a" />
        </Frame>
      );
    case "cucumber":
      return (
        <Frame bg="#d8f0cc">
          <rect x="8" y="16" width="28" height="13" rx="6.5" fill="#3f9a48" />
          <circle cx="16" cy="22" r="1.4" fill="#d8f4c8" />
          <circle cx="23" cy="21" r="1.4" fill="#d8f4c8" />
          <circle cx="29" cy="23" r="1.3" fill="#d8f4c8" />
        </Frame>
      );
    case "cabbage":
    case "lettuce":
      return (
        <Frame bg="#d8f0cc">
          <circle cx="22" cy="23" r="14" fill="#4eaa52" />
          <circle cx="22" cy="23" r="8" fill="#8fd46a" />
          <circle cx="22" cy="23" r="3.5" fill="#d4f0b0" />
        </Frame>
      );
    case "pepper":
      return (
        <Frame bg="#ffd4cc">
          <path d="M14 16h16c3 10-1 18-8 20s-11-10-8-20z" fill="#e23b32" />
          <path d="M22 16c0-5 3-8 5-7" stroke="#2f8a3a" strokeWidth="2.2" fill="none" />
        </Frame>
      );
    case "garlic":
      return (
        <Frame bg="#f6f0e4">
          <ellipse cx="22" cy="26" rx="11" ry="13" fill="#fffaf1" stroke="#c4a878" strokeWidth="1.5" />
          <path d="M22 13v6" stroke="#5a9a48" strokeWidth="2" />
        </Frame>
      );
    case "beet":
      return (
        <Frame bg="#f4d0dc">
          <circle cx="22" cy="26" r="12" fill="#b0244a" />
          <path d="M22 14c0-5 4-8 6-6" stroke="#2f8a3a" strokeWidth="2.2" fill="none" />
        </Frame>
      );
    case "orange":
      return (
        <Frame bg="#ffe0b8">
          <circle cx="22" cy="24" r="13" fill="#f07820" />
          <ellipse cx="17" cy="19" rx="3" ry="4" fill="#ffb060" />
          <path d="M22 11c1.4-4 4-5 5.5-3.5" stroke="#2f8a3a" strokeWidth="2" fill="none" />
        </Frame>
      );
    case "lemon":
      return (
        <Frame bg="#fff4b0">
          <ellipse cx="22" cy="24" rx="14" ry="10" fill="#f0d020" />
          <ellipse cx="17" cy="21" rx="3" ry="2" fill="#fff08a" />
        </Frame>
      );
    case "grape":
      return (
        <Frame bg="#eadcf8">
          <circle cx="16" cy="18" r="5.2" fill="#6b3ea8" />
          <circle cx="27" cy="18" r="5.2" fill="#7d4cbc" />
          <circle cx="21.5" cy="26" r="5.2" fill="#6b3ea8" />
          <circle cx="14" cy="28" r="4.6" fill="#7d4cbc" />
          <circle cx="29" cy="28" r="4.6" fill="#6b3ea8" />
        </Frame>
      );
    case "pear":
      return (
        <Frame bg="#eef4b8">
          <path d="M22 8c4 0 5.5 5 4 9 6 2.5 8.5 10 5 15s-13 5-17 0 0-12.5 5-15c-1.4-4 0-9 3-9z" fill="#c5d43a" />
        </Frame>
      );
    case "strawberry":
      return (
        <Frame bg="#ffd4d8">
          <path d="M22 38c-11-8-13-18-8-23 2.5 2.5 5 2.5 8 2.5s5.5 0 8-2.5c5 5 3 15-8 23z" fill="#e23b4a" />
          <path d="M14 15h16l-3 4H17z" fill="#2f8a3a" />
        </Frame>
      );
    case "avocado":
      return (
        <Frame bg="#dcecc0">
          <ellipse cx="22" cy="24" rx="12" ry="15" fill="#4e8a32" />
          <ellipse cx="22" cy="25" rx="5.5" ry="7" fill="#d2b05a" />
        </Frame>
      );
    case "mushroom":
      return (
        <Frame bg="#f3e6d4">
          <path d="M8 22c0-10 28-10 28 0H8z" fill="#d4784a" />
          <rect x="18" y="22" width="8" height="13" rx="3" fill="#fff6ea" />
        </Frame>
      );
    case "chicken":
      return (
        <Frame bg="#f8e0c0">
          <ellipse cx="25" cy="20" rx="13" ry="9" fill="#e8a85a" />
          <path d="M12 26c-3 5 0 11 6 11" stroke="#c47a28" strokeWidth="3" fill="none" />
        </Frame>
      );
    case "beef":
    case "meat":
      return (
        <Frame bg="#f8d4cc">
          <ellipse cx="22" cy="23" rx="15" ry="10" fill="#d4453a" />
          <ellipse cx="22" cy="23" rx="8" ry="4.5" fill="#f0a090" />
        </Frame>
      );
    case "sausage":
      return (
        <Frame bg="#f8d8cc">
          <rect x="6" y="16" width="32" height="12" rx="6" fill="#d45a3a" />
          <path d="M12 22h20" stroke="#f0a090" strokeWidth="2" />
        </Frame>
      );
    case "fish":
      return (
        <Frame bg="#d4eaf4">
          <ellipse cx="19" cy="23" rx="13" ry="8" fill="#3d8fbf" />
          <path d="M31 23l8-7v14z" fill="#2f7aa8" />
          <circle cx="12" cy="21" r="1.6" fill="#16324f" />
        </Frame>
      );
    case "shrimp":
      return (
        <Frame bg="#ffdcd4">
          <path d="M10 28c3-14 22-16 24-5-8 0-13 3-16 11-4-1-7-3-8-6z" fill="#f07868" />
        </Frame>
      );
    case "rice":
      return (
        <Frame bg="#f6f0e4">
          <path d="M9 18h26l-3 18H12z" fill="#fffaf1" stroke="#c4a878" strokeWidth="1.5" />
          <path d="M9 18c3-6 23-6 26 0" fill="#f3ead8" />
        </Frame>
      );
    case "pasta":
      return (
        <Frame bg="#fff0b8">
          <path d="M12 8c3 10 3 22 0 28" stroke="#f0c43a" strokeWidth="3" fill="none" />
          <path d="M20 7c3 10 3 23 0 29" stroke="#e0b020" strokeWidth="3" fill="none" />
          <path d="M28 8c3 10 3 22 0 28" stroke="#f0c43a" strokeWidth="3" fill="none" />
          <path d="M35 10c2 9 2 20 0 26" stroke="#e0b020" strokeWidth="3" fill="none" />
        </Frame>
      );
    case "flour":
    case "sugar":
    case "pantry":
    case "groceries":
      return (
        <Frame bg="#f3ead8">
          <path d="M10 12h24l-3 24H13z" fill="#fffaf1" stroke="#c4a878" strokeWidth="1.5" />
          <rect x="16" y="18" width="12" height="8" rx="1.5" fill="#e0c48a" />
        </Frame>
      );
    case "oil":
      return (
        <Frame bg="#f4ecc0">
          <rect x="15" y="14" width="14" height="22" rx="3" fill="#e0c43a" />
          <rect x="18" y="8" width="8" height="7" rx="1.5" fill="#3f8a48" />
        </Frame>
      );
    case "beans":
      return (
        <Frame bg="#f0dcc8">
          <ellipse cx="16" cy="22" rx="7" ry="10" fill="#a05a32" />
          <ellipse cx="28" cy="24" rx="7" ry="10" fill="#c46e3e" />
        </Frame>
      );
    case "honey":
      return (
        <Frame bg="#ffe4a8">
          <path d="M13 16h18l-1.5 20H14.5z" fill="#f0a820" />
          <rect x="17" y="10" width="10" height="7" rx="1.5" fill="#c47a18" />
        </Frame>
      );
    case "tea":
      return (
        <Frame bg="#e4f0d8">
          <path d="M10 16h20v12c0 6-4 10-10 10s-10-4-10-10z" fill="#fffaf1" stroke="#3d7a48" strokeWidth="1.6" />
          <path d="M30 20h6c0 6-2.5 8-6 8" stroke="#3d7a48" strokeWidth="1.8" fill="none" />
          <path d="M16 12c1-3 2-4 2-4M22 11c1-3 2-4 2-4" stroke="#7aaa62" strokeWidth="1.5" fill="none" />
        </Frame>
      );
    case "coffee":
      return (
        <Frame bg="#f0d8c0">
          <path d="M9 16h22v13c0 6-4.5 10-11 10S9 35 9 29z" fill="#6b3a22" />
          <ellipse cx="20" cy="16" rx="11" ry="3.4" fill="#3d2214" />
          <path d="M31 20h6c0 6-2.5 9-6 9" stroke="#6b3a22" strokeWidth="2.2" fill="none" />
          <path d="M16 10c1-3 2-4 2-4M22 9c1-3 2-4 2-4" stroke="#c4a078" strokeWidth="1.6" fill="none" />
          <ellipse cx="16" cy="22" rx="3" ry="2" fill="#8a5234" />
        </Frame>
      );
    case "water":
    case "drinks":
      return (
        <Frame bg="#d4eef8">
          <path d="M15 7h14l3 8v22H12V15z" fill="#7ec8e8" stroke="#2f7aa8" strokeWidth="1.5" />
          <rect x="18" y="4" width="8" height="5" rx="1" fill="#2f7aa8" />
        </Frame>
      );
    case "juice":
      return (
        <Frame bg="#ffe0b0">
          <path d="M15 7h14l3 8v22H12V15z" fill="#f0a030" stroke="#c47a18" strokeWidth="1.5" />
          <rect x="18" y="4" width="8" height="5" rx="1" fill="#c47a18" />
        </Frame>
      );
    case "chocolate":
      return (
        <Frame bg="#ead8c8">
          <rect x="8" y="12" width="28" height="20" rx="3" fill="#6b3a22" />
          <path d="M8 22h28M22 12v20" stroke="#8a5234" strokeWidth="1.6" />
        </Frame>
      );
    case "cookie":
      return (
        <Frame bg="#f6dfb8">
          <circle cx="22" cy="23" r="13" fill="#d9923e" />
          <circle cx="17" cy="20" r="1.8" fill="#6b3a22" />
          <circle cx="26" cy="18" r="1.8" fill="#6b3a22" />
          <circle cx="24" cy="28" r="1.8" fill="#6b3a22" />
        </Frame>
      );
    case "chips":
      return (
        <Frame bg="#ffe8a0">
          <path d="M12 10h20l-3 26H15z" fill="#f0c43a" />
          <path d="M15 20h14" stroke="#c49a18" strokeWidth="2" />
        </Frame>
      );
    case "nuts":
      return (
        <Frame bg="#f0dcc0">
          <ellipse cx="16" cy="23" rx="7" ry="10" fill="#d2a45a" />
          <ellipse cx="28" cy="23" rx="7" ry="10" fill="#b88840" />
        </Frame>
      );
    case "icecream":
      return (
        <Frame bg="#f8dce8">
          <circle cx="22" cy="16" r="10" fill="#f08aaa" />
          <path d="M13 20 22 38l9-18z" fill="#e0a04a" />
        </Frame>
      );
    case "pizza":
      return (
        <Frame bg="#ffe8b0">
          <path d="M22 6 38 36H6z" fill="#f0c43a" />
          <circle cx="19" cy="24" r="2.2" fill="#e23b32" />
          <circle cx="26" cy="28" r="2.2" fill="#e23b32" />
        </Frame>
      );
    case "fries":
      return (
        <Frame bg="#ffe0b0">
          <path d="M11 20h22l-3 18H14z" fill="#e23b32" />
          <rect x="14" y="8" width="4" height="16" rx="1.5" fill="#f0c43a" />
          <rect x="20" y="6" width="4" height="18" rx="1.5" fill="#e0b020" />
          <rect x="26" y="9" width="4" height="15" rx="1.5" fill="#f0c43a" />
        </Frame>
      );
    case "detergent":
      return (
        <Frame bg="#d4eef4">
          <rect x="11" y="14" width="22" height="22" rx="3" fill="#3d8fbf" />
          <rect x="16" y="8" width="12" height="7" rx="1.5" fill="#1a6b72" />
        </Frame>
      );
    case "dishsoap":
      return (
        <Frame bg="#d4f0ea">
          <rect x="15" y="14" width="14" height="22" rx="4" fill="#2f9a78" />
          <rect x="18" y="8" width="8" height="7" rx="1.5" fill="#1a6b72" />
          <rect x="17" y="20" width="10" height="8" rx="1.5" fill="#e8fff6" />
          <circle cx="12" cy="16" r="3" fill="#ffffff" opacity="0.9" />
          <circle cx="32" cy="14" r="2.4" fill="#ffffff" opacity="0.9" />
          <circle cx="30" cy="22" r="1.8" fill="#ffffff" opacity="0.85" />
        </Frame>
      );
    case "soap":
      return (
        <Frame bg="#f8e0e8">
          <rect x="8" y="16" width="28" height="16" rx="8" fill="#f0a0b8" />
          <ellipse cx="16" cy="22" rx="4" ry="2" fill="#ffd0dc" />
        </Frame>
      );
    case "paper":
      return (
        <Frame bg="#f6f0e4">
          <rect x="12" y="7" width="20" height="30" rx="2" fill="#fffaf1" stroke="#c4a878" strokeWidth="1.5" />
          <path d="M16 15h12M16 21h12M16 27h8" stroke="#c4a878" strokeWidth="1.6" />
        </Frame>
      );
    case "toothpaste":
      return (
        <Frame bg="#d4eef8">
          <rect x="7" y="16" width="26" height="13" rx="4" fill="#3d8fbf" />
          <rect x="32" y="19" width="6" height="7" rx="1.5" fill="#fffaf1" />
        </Frame>
      );
    case "petfood":
    case "pets":
      return (
        <Frame bg="#f0dcc0">
          <ellipse cx="22" cy="28" rx="13" ry="9" fill="#d2a45a" />
          <circle cx="14" cy="14" r="4" fill="#8a5234" />
          <circle cx="22" cy="11" r="4" fill="#8a5234" />
          <circle cx="30" cy="14" r="4" fill="#8a5234" />
        </Frame>
      );
    case "produce":
      return (
        <Frame bg="#ffe0c8">
          <circle cx="16" cy="26" r="10" fill="#e23b32" />
          <circle cx="28" cy="22" r="11" fill="#4eaa52" />
        </Frame>
      );
    case "canned":
      return (
        <Frame bg="#f0dcc8">
          <rect x="12" y="10" width="20" height="26" rx="3" fill="#d4784a" />
          <ellipse cx="22" cy="10" rx="10" ry="3.5" fill="#f0c8a0" />
          <rect x="16" y="18" width="12" height="8" rx="1" fill="#fff4e8" />
        </Frame>
      );
    case "snacks":
      return (
        <Frame bg="#f6dfb8">
          <circle cx="22" cy="23" r="13" fill="#e0a04a" />
          <circle cx="17" cy="20" r="1.8" fill="#8a5234" />
          <circle cx="26" cy="26" r="1.8" fill="#8a5234" />
        </Frame>
      );
    case "frozen":
      return (
        <Frame bg="#d4eef8">
          <rect x="8" y="10" width="28" height="24" rx="4" fill="#b9e0f0" stroke="#2f7aa8" strokeWidth="1.6" />
          <path d="M22 16v12M16 22h12" stroke="#2f7aa8" strokeWidth="2" />
        </Frame>
      );
    case "diet":
    case "family":
      return (
        <Frame bg="#f8e0e4">
          <circle cx="22" cy="22" r="12" fill="#f0a8b4" />
          <circle cx="22" cy="18" r="5" fill="#fff0f2" />
        </Frame>
      );
    case "home":
      return (
        <Frame bg="#d4eef4">
          <path d="M6 22 22 8l16 14v14H6z" fill="#3d8fbf" />
          <rect x="18" y="24" width="8" height="12" fill="#fffaf1" />
        </Frame>
      );
    case "care":
      return (
        <Frame bg="#f8e0e8">
          <rect x="14" y="7" width="16" height="30" rx="6" fill="#f0a0b8" />
          <rect x="18" y="12" width="8" height="6" rx="1.5" fill="#fff0f4" />
        </Frame>
      );
    case "pharmacy":
      return (
        <Frame bg="#ffd8d4">
          <rect x="8" y="16" width="28" height="13" rx="6.5" fill="#e23b32" />
          <path d="M22 18v9M17.5 22.5h9" stroke="#fffaf1" strokeWidth="2.2" />
        </Frame>
      );
    case "clothing":
      return (
        <Frame bg="#d4e4f4">
          <path d="M12 12h20l4 8-6 3v13H14V23l-6-3z" fill="#3d7ea6" />
        </Frame>
      );
    case "housewares":
      return (
        <Frame bg="#f3ead8">
          <ellipse cx="22" cy="26" rx="15" ry="8" fill="#e0c48a" />
          <ellipse cx="22" cy="23" rx="10" ry="4" fill="#fffaf1" />
        </Frame>
      );
    case "electronics":
      return (
        <Frame bg="#d4e4e0">
          <rect x="14" y="7" width="16" height="30" rx="3" fill="#1a6b72" />
          <rect x="17" y="12" width="10" height="12" rx="1.5" fill="#d4eef8" />
        </Frame>
      );
    default:
      return (
        <Frame bg="#f3ead8">
          <path d="M10 12h24l-3 24H13z" fill="#fffaf1" stroke="#c4a878" strokeWidth="1.5" />
        </Frame>
      );
  }
}

export function ProductMark({ product, name }: { product: Pick<Product, "id" | "name" | "catalogId" | "categoryId">; name: string }) {
  const kind = productArtKey(product, name);
  return (
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl">
      <Art kind={kind} />
    </span>
  );
}
