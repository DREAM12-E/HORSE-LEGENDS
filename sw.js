// Service worker minimal pour HORSE LEGENDS (version autonome GitHub Pages).
// Aucune mise en cache : le jeu est un fichier unique toujours servi à jour.
// Sa présence rend l'application détectée comme « installable » par Chrome.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", () => {});
