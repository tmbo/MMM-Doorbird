/* MagicMirror² module: MMM-DoorBird
 * Zeigt den DoorBird-Livestream nur, solange geklingelt wurde:
 * MJPEG direkt von der Türstation oder HD mit Ton über go2rtc (Option go2rtcUrl).
 *
 * Auslöser (GET auf dem MagicMirror-Server, siehe node_helper.js, jeweils mit apiKey):
 *   /doorbird/ring  Bild (und Ton) anzeigen
 *   /doorbird/talk  zusätzlich das Mikrofon des Spiegels öffnen (Gegensprechen)
 *   /doorbird/hide  alles beenden
 * Andere Module können dasselbe per Notification auslösen:
 *   DOORBIRD_RING, DOORBIRD_TALK, DOORBIRD_HIDE
 */
/* global Module, MM, Log */
Module.register("MMM-DoorBird", {
  defaults: {
    host: "",          // IP der Türstation (nur für MJPEG ohne go2rtc)
    user: "",          // DoorBird-Benutzer (nur für MJPEG ohne go2rtc)
    password: "",
    apiKey: "",        // Pflicht für /doorbird/ring, /talk und /hide

    // Optional: HD-Stream über go2rtc statt MJPEG. Leer lassen = MJPEG direkt.
    go2rtcUrl: "",             // z. B. "http://localhost:1984"
    go2rtcStream: "doorbird",  // Name des Streams in go2rtc.yaml
    go2rtcPlayer: "webrtc",    // "webrtc" = eigener Player (Ton, Gegensprechen),
                               // "iframe" = go2rtc-Seite einbetten (nur Bild)
    go2rtcMode: "webrtc,mse",  // nur für go2rtcPlayer "iframe"
    aspectRatio: "16 / 9",     // Seitenverhältnis des Players (nur go2rtc)
    audio: true,               // Ton der Türstation abspielen (nur "webrtc")
    talkOnRing: false,         // true = Mikrofon bei jedem Klingeln sofort öffnen
    talkDuration: 60,          // Sekunden, die ein Gespräch offen bleibt

    duration: 60,      // Sekunden, die das Bild sichtbar bleibt
    width: "100%",     // Breite des Bildes innerhalb der Region
    hideModules: [],   // Modulnamen, die während der Anzeige ausgeblendet werden
    title: "Es hat geklingelt",
    talkTitle: "Mikrofon ist an"
  },

  start() {
    this.active = false;
    this.talk = false;
    this.timer = null;
    this.session = null; // laufende WebRTC-Verbindung zu go2rtc
    this.header = null;
    // Öffnet die Socket-Verbindung zum node_helper und übergibt den apiKey.
    this.sendSocketNotification("INIT", { apiKey: this.config.apiKey });
  },

  getDom() {
    const wrapper = document.createElement("div");
    if (!this.active) return wrapper; // kein Player = kein offener Stream

    const text = this.talk ? this.config.talkTitle : this.config.title;
    if (text) {
      const header = document.createElement("div");
      header.className = "small bright";
      header.textContent = text;
      wrapper.appendChild(header);
      this.header = header;
    }

    let media;
    if (!this.config.go2rtcUrl) media = this.createImage();
    else if (this.config.go2rtcPlayer === "iframe") media = this.createFrame();
    else media = this.createVideo();
    wrapper.appendChild(media);
    return wrapper;
  },

  applyMediaStyle(el) {
    el.style.display = "block";
    el.style.margin = "0 auto";
    el.style.width = this.config.width;
    el.style.maxHeight = "calc(100vh - 160px)"; // nie höher als der Bildschirm
    el.style.borderRadius = "6px";
  },

  go2rtcBase() {
    return this.config.go2rtcUrl.replace(/\/+$/, "");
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

  // go2rtc-eigene Player-Seite im iframe: nur Bild, kein Gegensprechen.
  createFrame() {
    const frame = document.createElement("iframe");
    frame.src =
      this.go2rtcBase() +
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

  // Eigener WebRTC-Player: Bild, Ton und auf Wunsch das Mikrofon.
  createVideo() {
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = !this.config.audio;
    // Eindeutiges Attribut, damit MagicMirror das Element bei jedem
    // Verbindungsaufbau wirklich austauscht.
    video.setAttribute("data-session", String(Date.now()));
    this.applyMediaStyle(video);
    video.style.aspectRatio = this.config.aspectRatio;
    video.style.background = "#000";
    video.style.objectFit = "contain";
    this.startSession(video, this.talk);
    return video;
  },

  // Baut die WebRTC-Verbindung zu go2rtc auf. go2rtc verbindet sich erst
  // dadurch mit der Türstation und trennt wieder, wenn die Verbindung endet.
  async startSession(video, talk) {
    this.stopSession();
    const session = { pc: new RTCPeerConnection(), ws: null, mic: null };
    this.session = session;
    const pc = session.pc;
    const current = () => this.session === session;

    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.ontrack = (event) => {
      if (!video.srcObject) video.srcObject = new MediaStream();
      video.srcObject.addTrack(event.track);
      // Falls der Browser Ton ohne Klick verweigert: stumm weiterspielen.
      Promise.resolve(video.play()).catch(() => {
        video.muted = true;
        Promise.resolve(video.play()).catch(() => {});
      });
    };

    if (talk) {
      try {
        session.mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        if (!current()) {
          session.mic.getTracks().forEach((t) => t.stop());
          return;
        }
        session.mic.getAudioTracks().forEach((track) => {
          pc.addTransceiver(track, { direction: "sendonly" });
        });
      } catch (err) {
        Log.error("MMM-DoorBird: Mikrofon nicht verfügbar, nur Mithören.", err);
        if (!current()) return;
        // Nicht "Mikrofon ist an" anzeigen, wenn es nicht stimmt.
        this.talk = false;
        if (this.header) this.header.textContent = this.config.title;
      }
    }

    const url =
      this.go2rtcBase().replace(/^http/, "ws") +
      "/api/ws?src=" + encodeURIComponent(this.config.go2rtcStream);
    const ws = new WebSocket(url);
    session.ws = ws;
    const send = (type, value) => {
      if (ws.readyState === 1) ws.send(JSON.stringify({ type, value }));
    };

    ws.onopen = async () => {
      if (!current()) return;
      pc.onicecandidate = (event) => {
        send("webrtc/candidate", event.candidate ? event.candidate.candidate : "");
      };
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        send("webrtc/offer", offer.sdp);
      } catch (err) {
        Log.error("MMM-DoorBird: WebRTC-Angebot fehlgeschlagen.", err);
      }
    };
    ws.onmessage = (event) => {
      if (!current()) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch (err) { return; }
      if (msg.type === "webrtc/answer") {
        Promise.resolve(pc.setRemoteDescription({ type: "answer", sdp: msg.value }))
          .catch((err) => Log.error("MMM-DoorBird: WebRTC-Antwort abgelehnt.", err));
      } else if (msg.type === "webrtc/candidate") {
        Promise.resolve(pc.addIceCandidate({ candidate: msg.value, sdpMid: "0" })).catch(() => {});
      } else if (msg.type === "error") {
        Log.error("MMM-DoorBird: go2rtc meldet: " + msg.value);
      }
    };
    ws.onerror = () => Log.error("MMM-DoorBird: go2rtc nicht erreichbar unter " + url);
  },

  stopSession() {
    const session = this.session;
    this.session = null;
    if (!session) return;
    if (session.mic) session.mic.getTracks().forEach((t) => t.stop());
    if (session.ws) { try { session.ws.close(); } catch (err) { /* schon zu */ } }
    try { session.pc.close(); } catch (err) { /* schon zu */ }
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

  // on: Bild zeigen oder beenden. talk: Mikrofon offen.
  setActive(on, talk = false) {
    clearTimeout(this.timer);
    talk = on && talk;
    const visibilityChanged = on !== this.active;
    const changed = visibilityChanged || talk !== this.talk;
    this.active = on;
    this.talk = talk;
    if (visibilityChanged) this.setOthersHidden(on);
    if (changed) {
      if (!on) this.stopSession();
      this.updateDom(300); // baut den Player (und damit die Verbindung) neu auf
    }
    if (on) {
      const seconds = talk ? this.config.talkDuration : this.config.duration;
      this.timer = setTimeout(() => this.setActive(false), seconds * 1000);
    }
  },

  handle(notification) {
    if (notification === "DOORBIRD_RING") {
      // Ein erneutes Klingeln beendet ein laufendes Gespräch nicht.
      this.setActive(true, this.talk || this.config.talkOnRing);
    }
    if (notification === "DOORBIRD_TALK") this.setActive(true, true);
    if (notification === "DOORBIRD_HIDE") this.setActive(false);
  },

  // Von anderen Modulen
  notificationReceived(notification) {
    this.handle(notification);
  },

  // Vom eigenen node_helper (HTTP-Aufrufe /doorbird/...)
  socketNotificationReceived(notification) {
    this.handle(notification);
  }
});
