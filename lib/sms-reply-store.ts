// ============================================================
// DoseUp — Server-side SMS reply tracking store
// Maps a phone number → most recent pending dose so the Twilio
// reply webhook can look up which dose the user is confirming.
// ============================================================

interface PendingReply {
  doseId: string;
  uid: string;
  medName: string;
  expiresAt: number; // ms timestamp — entries expire after 2 hours
}

// Module-level Map — persists for the lifetime of the Node process
const store = new Map<string, PendingReply>();

/** Store a pending reply when an SMS is dispatched. */
export function storePendingReply(phone: string, doseId: string, uid: string, medName: string) {
  store.set(phone, {
    doseId,
    uid,
    medName,
    expiresAt: Date.now() + 2 * 60 * 60 * 1000, // 2 hours
  });
}

/** Look up the pending reply for a phone number. Returns null if not found or expired. */
export function lookupPendingReply(phone: string): PendingReply | null {
  const entry = store.get(phone);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(phone);
    return null;
  }
  return entry;
}

/** Remove a resolved reply. */
export function clearPendingReply(phone: string) {
  store.delete(phone);
}
