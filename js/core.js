// ===== ONLINE / OFFLINE BADGE =====
function updateNetBadge() {
  const badge = document.getElementById('net-badge');
  if (!badge) return;
  const on = navigator.onLine;
  const ready = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
  badge.textContent = !on ? '◉ Offline' : ready ? '✦ Offline-ready' : '● Online';
  badge.classList.toggle('is-offline', !on);
}
window.addEventListener('online', updateNetBadge);
window.addEventListener('offline', updateNetBadge);

// ===== SERVICE WORKER =====
// Must be a real file: browsers refuse to register a worker from a blob: URL.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  navigator.serviceWorker.addEventListener('controllerchange', updateNetBadge);
}
updateNetBadge();
