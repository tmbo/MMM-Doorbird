/* MagicMirror² module: MMM-DoorBird
 * Zeigt den DoorBird-Livestream (MJPEG) nur, solange geklingelt wurde.
 * Auslöser: GET /doorbird/ring?apiKey=... auf dem MagicMirror-Server (node_helper.js)
 *           oder Notification DOORBIRD_RING von einem anderen Modul.
 * Vorzeitig schließen: GET /doorbird/hide bzw. Notification DOORBIRD_HIDE.
 */
Module.register("MMM-DoorBird", {
  defaults: {
    host: "",          // IP der Türstation, z. B. "192.168.1.50"
    user: "",          // eigener DoorBird-Benutzer nur für den Spiegel
    password: "",
    apiKey: "",        // Pflicht für /doorbird/ring und /doorbird/hide
    duration: 60,      // Sekunden, die das Bild sichtbar bleibt
    width: "100%",     // Breite des Bildes innerhalb der Region
    hideModules: [],   // Modulnamen, die während der Anzeige ausgeblendet werden
    title: "Es hat geklingelt"
  },

  start() {
    this.active = false;
    this.timer = null;
    // Öffnet die Socket-Verbindung zum node_helper und übergibt den apiKey.
    this.sendSocketNotification("INIT", { apiKey: this.config.apiKey });
  },

  getDom() {
    const wrapper = document.createElement("div");
    if (!this.active) return wrapper; // kein <img> = kein offener Stream

    if (this.config.title) {
      const header = document.createElement("div");
      header.className = "small bright";
      header.textContent = this.config.title;
      wrapper.appendChild(header);
    }

    const img = document.createElement("img");
    const q =
      "http-user=" + encodeURIComponent(this.config.user) +
      "&http-password=" + encodeURIComponent(this.config.password) +
      "&t=" + Date.now(); // Cache umgehen, Stream neu aufbauen
    img.src = "http://" + this.config.host + "/bha-api/video.cgi?" + q;
    img.style.display = "block";
    img.style.margin = "0 auto";
    img.style.width = this.config.width;
    img.style.maxHeight = "calc(100vh - 160px)"; // nie höher als der Bildschirm
    img.style.objectFit = "contain";
    img.style.borderRadius = "6px";
    wrapper.appendChild(img);
    return wrapper;
  },

  // Blendet die in hideModules genannten Module aus bzw. wieder ein.
  // Der lockString sorgt dafür, dass nur dieses Modul sie wieder einblendet.
  setOthersHidden(hidden) {
    const names = this.config.hideModules || [];
    if (names.length === 0) return;
    const options = { lockString: this.identifier };
    MM.getModules()
      .filter((m) => names.includes(m.name))
      .forEach((m) => {
        if (hidden) m.hide(500, () => {}, options);
        else m.show(500, () => {}, options);
      });
  },

  setActive(on) {
    clearTimeout(this.timer);
    this.active = on;
    this.setOthersHidden(on);
    this.updateDom(300);
    if (on) {
      this.timer = setTimeout(() => this.setActive(false), this.config.duration * 1000);
    }
  },

  handle(notification) {
    if (notification === "DOORBIRD_RING") this.setActive(true);
    if (notification === "DOORBIRD_HIDE") this.setActive(false);
  },

  // Von anderen Modulen (z. B. MMM-Remote-Control)
  notificationReceived(notification) {
    this.handle(notification);
  },

  // Vom eigenen node_helper (HTTP-Aufruf /doorbird/ring)
  socketNotificationReceived(notification) {
    this.handle(notification);
  }
});
