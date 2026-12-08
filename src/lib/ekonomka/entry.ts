const GUEST_ENTRY_KEY = "ekonomka.guestEntry";
const listeners = new Set<() => void>();

let guestChosen = false;

function emit() {
  listeners.forEach((listener) => listener());
}

function clearStoredGuestFlag() {
  try {
    localStorage.removeItem(GUEST_ENTRY_KEY);
    sessionStorage.removeItem(GUEST_ENTRY_KEY);
  } catch {
    /* ignore */
  }
}

export function subscribeGuest(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

if (typeof window !== "undefined") clearStoredGuestFlag();

export function hasGuestEntry() {
  return guestChosen;
}

export function chooseGuestEntry() {
  guestChosen = true;
  clearStoredGuestFlag();
  emit();
}

export function clearGuestEntry() {
  guestChosen = false;
  clearStoredGuestFlag();
  emit();
}
