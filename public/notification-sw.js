// ============================================================
// DoseUp — Notification Service Worker  (v3 — no duplicates)
// Handles persistent dose reminder notifications with actions
// ============================================================

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// ── Show notification (called from page via postMessage) ──────────────────────
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'SHOW_DOSE_NOTIFICATION') return;
  const { title, body, tag, doseId } = e.data;
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      // NOTE: No icon/badge — public/icons/ folder does not exist.
      // Removing broken paths prevents silent notification failures.
      tag: tag || 'dose-' + doseId,
      requireInteraction: true,
      vibrate: [200, 100, 200, 100, 200],
      data: { doseId },
      actions: [
        { action: 'taken',     title: '✅ Taken' },
        { action: 'not_taken', title: '❌ Not Taken' },
      ],
    })
  );
});

// ── Notification click ────────────────────────────────────────────────────────
self.addEventListener('notificationclick', (e) => {
  const doseId = e.notification.data?.doseId;
  e.notification.close();

  if (e.action === 'taken' || e.action === 'not_taken') {
    const msgType = e.action === 'taken' ? 'SW_MARK_TAKEN' : 'SW_MARK_NOT_TAKEN';
    e.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
        // Post to every open tab so state updates regardless of which tab is active
        cs.forEach((c) => c.postMessage({ type: msgType, doseId }));
        const focused = cs[0];
        if (focused) return focused.focus();
        return self.clients.openWindow('/dashboard');
      })
    );
    return;
  }

  // Default click (no action button) → open / focus dashboard
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      const dash = cs.find((c) => c.url.includes('/dashboard'));
      if (dash) return dash.focus();
      return self.clients.openWindow('/dashboard');
    })
  );
});

// ── Push (future web-push integration) ───────────────────────────────────────
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data?.json() ?? {}; } catch { data = { body: e.data?.text() ?? 'Medication reminder' }; }
  e.waitUntil(
    self.registration.showNotification(data.title || '💊 DoseUp Reminder', {
      body: data.body || 'You have a medication due.',
      tag: data.tag || 'dose-push',
      requireInteraction: true,
      data: data.data || {},
      actions: [
        { action: 'taken',     title: '✅ Taken' },
        { action: 'not_taken', title: '❌ Not Taken' },
      ],
    })
  );
});
