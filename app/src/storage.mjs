const ARRAY_KEYS = new Set(["b20shop.cart", "b20shop.saved", "b20shop.orders"]);

function validateStoredValue(key, value) {
  if (ARRAY_KEYS.has(key) && !Array.isArray(value)) throw new TypeError("Invalid saved collection");
  if (key === "b20shop.cart" && !value.every((item) =>
    item && Number.isInteger(item.id) && Number.isInteger(item.quantity) && item.quantity > 0)) {
    throw new TypeError("Invalid saved cart");
  }
  if (key === "b20shop.saved" && !value.every(Number.isInteger)) throw new TypeError("Invalid saved items");
  if (key === "b20shop.orders" && !value.every((item) => item && typeof item === "object" && !Array.isArray(item))) {
    throw new TypeError("Invalid saved order list");
  }
  if (key === "b20shop.account" && value !== null && (typeof value !== "object" || Array.isArray(value))) {
    throw new TypeError("Invalid saved demo account");
  }
}

export function readStoredValue(key, fallback, storage) {
  try {
    const store = storage ?? globalThis.localStorage;
    const raw = store.getItem(key);
    if (raw === null) return { value: fallback, blocked: false };
    const value = JSON.parse(raw);
    validateStoredValue(key, value);
    return { value, blocked: false };
  } catch {
    // Never overwrite unreadable data merely because a fallback is rendered.
    return { value: fallback, blocked: true };
  }
}

export function writeStoredValue(key, value, storage) {
  try {
    const store = storage ?? globalThis.localStorage;
    const serialized = JSON.stringify(value);
    if (typeof serialized !== "string") return false;
    // Validate the serialized representation before touching existing records.
    validateStoredValue(key, JSON.parse(serialized));
    // Preserve records that became unreadable after the caller hydrated its state.
    const existing = store.getItem(key);
    if (existing !== null) validateStoredValue(key, JSON.parse(existing));
    store.setItem(key, serialized);
    // A storage shim may silently discard writes without throwing. Verify persistence.
    return store.getItem(key) === serialized;
  } catch {
    return false;
  }
}

// Save a demo order before React clears the cart. A storage failure must not
// turn an unsaved in-memory order into a misleading completed checkout.
export function persistDemoOrder(orders, order, storage) {
  if (!Array.isArray(orders) || !order || typeof order.id !== "string") return null;
  // Reject a stale checkout snapshot rather than erasing orders written by another tab.
  const current = readStoredValue("b20shop.orders", [], storage);
  if (current.blocked || JSON.stringify(current.value) !== JSON.stringify(orders)) return null;
  // Reject repeated IDs without altering existing demo orders or the cart.
  if (orders.some((existing) => existing.id === order.id)) return null;
  const nextOrders = [order, ...orders];
  return writeStoredValue("b20shop.orders", nextOrders, storage) ? nextOrders : null;
}
