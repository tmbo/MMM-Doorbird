/* MMM-DoorBird node helper
 * Stellt eigene URLs auf dem MagicMirror-Server bereit, damit kein
 * MMM-Remote-Control nötig ist:
 *   GET /doorbird/ring  -> Stream anzeigen
 *   GET /doorbird/talk  -> zusätzlich das Mikrofon öffnen (Gegensprechen)
 *   GET /doorbird/hide  -> Stream ausblenden, Gespräch beenden
 *
 * Jeder Aufruf braucht den in config.js hinterlegten apiKey, entweder als
 * Query-Parameter (?apiKey=...) oder als Header (X-API-Key: ... bzw.
 * Authorization: Bearer ...). Ohne konfigurierten Key wird alles abgelehnt.
 * Zusätzlich gilt wie üblich ipWhitelist aus config.js.
 */
const crypto = require("node:crypto");
const NodeHelper = require("node_helper");

module.exports = NodeHelper.create({
  start() {
    this.apiKey = null; // kommt per INIT vom Frontend (aus config.js)

    const route = (path, notification) => {
      this.expressApp.get(path, (req, res) => {
        if (!this.apiKey) {
          return res.status(403).json({ success: false, error: "apiKey not configured" });
        }
        if (!this.keyMatches(this.extractKey(req))) {
          return res.status(401).json({ success: false, error: "invalid apiKey" });
        }
        this.sendSocketNotification(notification);
        res.json({ success: true, notification });
      });
    };

    route("/doorbird/ring", "DOORBIRD_RING");
    route("/doorbird/talk", "DOORBIRD_TALK");
    route("/doorbird/hide", "DOORBIRD_HIDE");
  },

  extractKey(req) {
    const query = req.query || {};
    const headers = req.headers || {};
    if (typeof query.apiKey === "string") return query.apiKey;
    if (typeof headers["x-api-key"] === "string") return headers["x-api-key"];
    const auth = headers.authorization;
    if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
      return auth.slice(7).trim();
    }
    return null;
  },

  // Vergleich über Hashes: konstante Laufzeit, unabhängig von der Länge.
  keyMatches(candidate) {
    if (typeof candidate !== "string" || candidate.length === 0) return false;
    const hash = (value) => crypto.createHash("sha256").update(value).digest();
    return crypto.timingSafeEqual(hash(candidate), hash(this.apiKey));
  },

  socketNotificationReceived(notification, payload) {
    if (notification !== "INIT") return;
    const key = payload && payload.apiKey;
    this.apiKey = typeof key === "string" && key.length > 0 ? key : null;
  }
});
