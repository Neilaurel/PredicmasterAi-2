export function registerPWA() {
  if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then(
        (registration) => {
          console.log('[SmartPick PWA] ServiceWorker registered successfully:', registration.scope);
        },
        (err) => {
          console.log('[SmartPick PWA] ServiceWorker registration failed:', err);
        }
      );
    });
  }
}
