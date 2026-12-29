/* MagicMirror² module: MMM-DoorBird
 * Zeigt den DoorBird-Livestream nur, solange geklingelt wurde:
 * MJPEG direkt von der Türstation oder HD über go2rtc (Option go2rtcUrl).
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
    // Optional: HD-Stream über go2rtc statt MJPEG. Leer lassen = MJPEG direkt.
    go2rtcUrl: "",             // z. B. "http://localhost:1984"
    go2rtcStream: "doorbird",  // Name des Streams in go2rtc.yaml
    go2rtcMode: "webrtc,mse",  // Wiedergabetechnik des go2rtc-Players
    aspectRatio: "16 / 9",     // Seitenverhältnis des Players (nur go2rtc)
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

    wrapper.appendChild(this.config.go2rtcUrl ? this.createPlayer() : this.createImage());
    return wrapper;
  },

  applyMediaStyle(el) {
    el.style.display = "block";
    el.style.margin = "0 auto";
    el.style.width = this.config.width;
    el.style.maxHeight = "calc(100vh - 160px)"; // nie höher als der Bildschirm
    el.style.borderRadius = "6px";
  },

  // MJPEG direkt von der Türstation (niedrige Auflösung, kein Zusatzdienst).
  createImage() {
    const img = document.createElement("img");
    const q =
      "http-user=" + encodeURIComponent(this.config.user) +
      "&http-password=" + encodeURIComponent(this.config.password) +
      "&t=" + Date.now(); // Cache umgehen, Stream neu aufbauen
    img.src = "http://" + this.config.host + "/bha-api/video.cgi?" + q;
    this.applyMediaStyle(img);
    img.style.objectFit = "contain";
    return img;
  },

  // HD-Stream über den go2rtc-Player. Das iframe existiert nur, solange das
  // Bild gezeigt wird; mit dem Entfernen endet auch die Verbindung zur Kamera.
  createPlayer() {
    const frame = document.createElement("iframe");
    frame.src =
      this.config.go2rtcUrl.replace(/\/+$/, "") +
      "/stream.html?src=" + encodeURIComponent(this.config.go2rtcStream) +
      "&mode=" + encodeURIComponent(this.config.go2rtcMode);
    frame.allow = "autoplay";
    frame.scrolling = "no";
    this.applyMediaStyle(frame);
    frame.style.aspectRatio = this.config.aspectRatio;
    frame.style.border = "0";
    frame.style.background = "#000";
    return frame;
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
