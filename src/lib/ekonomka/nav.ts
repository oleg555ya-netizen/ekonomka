export type WalletTab = "cards" | "banks" | "coupons";
export type CartPane = "list" | "stock" | "deals";
export type DealsView = "list" | "map";

let walletTab: WalletTab = "cards";
let cartPane: CartPane = "list";
let dealsView: DealsView = "list";
let radarArm = false;
const walletListeners = new Set<() => void>();
const cartListeners = new Set<() => void>();
const dealListeners = new Set<() => void>();

export function getWalletTab() {
  return walletTab;
}

export function setWalletTab(tab: WalletTab) {
  walletTab = tab;
  walletListeners.forEach((listener) => listener());
}

export function subscribeWalletTab(listener: () => void) {
  walletListeners.add(listener);
  return () => walletListeners.delete(listener);
}

export function getCartPane() {
  return cartPane;
}

export function setCartPane(pane: CartPane) {
  cartPane = pane;
  cartListeners.forEach((listener) => listener());
}

export function subscribeCartPane(listener: () => void) {
  cartListeners.add(listener);
  return () => cartListeners.delete(listener);
}

export function getDealsView() {
  return dealsView;
}

export function setDealsView(view: DealsView) {
  dealsView = view;
  dealListeners.forEach((listener) => listener());
}

export function armRadar(preferList = false) {
  radarArm = true;
  dealsView = preferList ? "list" : "map";
  dealListeners.forEach((listener) => listener());
}

export function takeRadarArm() {
  const armed = radarArm;
  radarArm = false;
  return armed;
}

export function subscribeDealsView(listener: () => void) {
  dealListeners.add(listener);
  return () => dealListeners.delete(listener);
}

let cartEditor = 0;
let cartEditorSeen = 0;
const editorListeners = new Set<() => void>();

export function openCartEditor() {
  cartPane = "list";
  cartEditor += 1;
  cartListeners.forEach((listener) => listener());
  editorListeners.forEach((listener) => listener());
}

export function getCartEditor() {
  return cartEditor;
}

export function takeCartEditor() {
  if (cartEditor === cartEditorSeen) return false;
  cartEditorSeen = cartEditor;
  return true;
}

export function subscribeCartEditor(listener: () => void) {
  editorListeners.add(listener);
  return () => editorListeners.delete(listener);
}
