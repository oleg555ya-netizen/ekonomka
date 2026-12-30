import { chainKey } from "./catalog";
import { normalizeName } from "./ids";
import { catalogCanonicalName, matchQuickName, quickByProductId } from "./quick-catalog";
import type { AppState, ListItem } from "./types";

export type CartRef = {
  customName?: string;
  productId?: string;
  catalogId?: string;
  storeId?: string;
  storeName?: string;
  unit?: string;
};

function storePart(state: AppState, storeId?: string, storeName?: string) {
  const id = storeId?.trim() ?? "";
  if (id && !id.startsWith("area:")) {
    const root = id.split("~")[0] ?? id;
    const store = state.stores.find((entry) => entry.id === id || entry.id === root);
    if (store?.name) return chainKey(store.name);
    return root.toLowerCase();
  }
  const name = storeName?.trim() ?? "";
  return name ? chainKey(name) : "";
}

function identityPart(state: AppState, ref: CartRef) {
  const catalogId = ref.catalogId?.trim() ?? "";
  if (catalogId) return `c:${catalogId}`;
  const productId = ref.productId?.trim() ?? "";
  if (productId) {
    const product = state.products.find((entry) => entry.id === productId);
    if (product?.catalogId?.trim()) return `c:${product.catalogId.trim()}`;
    const quick = quickByProductId(productId);
    if (quick) return `c:${quick.id}`;
    return `p:${productId}`;
  }
  const named = ref.customName?.trim() ?? "";
  const quick = named ? matchQuickName(named) : undefined;
  if (quick) return `c:${quick.id}`;
  return `n:${normalizeName(named)}`;
}

function namePart(state: AppState, ref: CartRef) {
  const named = ref.customName?.trim() ?? "";
  if (named) return normalizeName(named);
  const product = ref.productId ? state.products.find((entry) => entry.id === ref.productId) : undefined;
  if (product?.name) return normalizeName(product.name);
  const catalogId = ref.catalogId || product?.catalogId || (ref.productId ? quickByProductId(ref.productId)?.id : undefined);
  if (catalogId) return normalizeName(catalogCanonicalName(catalogId));
  return normalizeName(ref.productId ?? "");
}

/** Stable cart key: normalized name, store chain, and unit. */
export function itemKey(state: AppState, ref: CartRef) {
  const name = namePart(state, ref);
  const identity = identityPart(state, ref);
  const store = storePart(state, ref.storeId, ref.storeName);
  const unit = (ref.unit ?? "").trim();
  return `${identity}|${name}|${store}|${unit}`;
}

export function listItemRef(item: ListItem): CartRef {
  return {
    customName: item.customName,
    productId: item.productId,
    catalogId: item.catalogId,
    storeId: item.targetStoreId,
    unit: item.unit,
  };
}

export function listItemKey(state: AppState, item: ListItem) {
  return itemKey(state, listItemRef(item));
}

function sameCartSlot(state: AppState, left: CartRef, right: CartRef, anyStore = false, anyUnit = false) {
  const sameIdentity = identityPart(state, left) === identityPart(state, right);
  const sameName = Boolean(namePart(state, left)) && namePart(state, left) === namePart(state, right);
  if (!sameIdentity && !sameName) return false;
  const leftStore = storePart(state, left.storeId, left.storeName);
  const rightStore = storePart(state, right.storeId, right.storeName);
  if (!anyStore && leftStore !== rightStore) return false;
  if (anyStore && leftStore && rightStore && leftStore !== rightStore) return false;
  if (anyUnit) return true;
  const leftUnit = (left.unit ?? "").trim();
  const rightUnit = (right.unit ?? "").trim();
  if (leftUnit && rightUnit && leftUnit !== rightUnit) return false;
  return true;
}

/** True when this name + store + unit is already on the planned cart. */
export function isInCart(state: AppState, keyOrRef: string | CartRef, anyStore = false, anyUnit = false) {
  if (typeof keyOrRef === "string") {
    return state.list.some((item) => !item.separate && listItemKey(state, item) === keyOrRef);
  }
  return state.list.some((item) => !item.separate && sameCartSlot(state, listItemRef(item), keyOrRef, anyStore, anyUnit));
}

/** Planned cart lines for the same shared matcher as isInCart. */
export function cartItemsMatching(state: AppState, keyOrRef: string | CartRef, anyStore = false, anyUnit = false) {
  if (typeof keyOrRef === "string") {
    return state.list.filter((item) => !item.separate && listItemKey(state, item) === keyOrRef);
  }
  return state.list.filter((item) => !item.separate && sameCartSlot(state, listItemRef(item), keyOrRef, anyStore, anyUnit));
}
