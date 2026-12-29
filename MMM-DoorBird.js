/* MagicMirror² module: MMM-DoorBird
 * Zeigt den DoorBird-Livestream (MJPEG) nur, solange geklingelt wurde.
 * Auslöser: Notification DOORBIRD_RING (z. B. über MMM-Remote-Control).
 * Vorzeitig schließen: Notification DOORBIRD_HIDE.
 */
Module.register("MMM-DoorBird", {
  defaults: {
    host: "",          // IP der Türstation, z. B. "192.168.1.50"
    user: "",          // eigener DoorBird-Benutzer nur für den Spiegel
    password: "",
    duration: 60,      // Sekunden, die das Bild sichtbar bleibt
    width: "640px",
    title: "Es hat geklingelt"
  },

  start() {
    this.active = false;
    this.timer = null;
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
    img.style.width = this.config.width;
    img.style.borderRadius = "6px";
    wrapper.appendChild(img);
    return wrapper;
  },

  setActive(on) {
    clearTimeout(this.timer);
    this.active = on;
    this.updateDom(300);
    if (on) {
      this.timer = setTimeout(() => this.setActive(false), this.config.duration * 1000);
    }
  },

  notificationReceived(notification) {
    if (notification === "DOORBIRD_RING") this.setActive(true);
    if (notification === "DOORBIRD_HIDE") this.setActive(false);
  }
});
