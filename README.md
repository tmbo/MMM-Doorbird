# MMM-DoorBird

MagicMirror²-Modul: zeigt den DoorBird-Livestream (MJPEG), sobald geklingelt wird, und blendet ihn nach `duration` Sekunden wieder aus.

Status: Stream-URL an der Türstation geprüft; Zusammenspiel auf dem Spiegel noch nicht bestätigt.

## Installation

Auf dem Spiegel muss der Ordner `MMM-DoorBird` heißen:

```sh
cd ~/MagicMirror/modules
git clone <dieses-repo> MMM-DoorBird   # oder Ordner kopieren
```

## config.js

```js
{
  module: "MMM-DoorBird",
  position: "middle_center",
  config: {
    host: "192.168.x.x",
    user: "…",
    password: "…",
    apiKey: "langer-zufallsstring",   // z. B. aus `openssl rand -hex 24`
    duration: 60,
    width: "100%",                    // Standard; z. B. "640px" für ein kleineres Bild
    hideModules: ["MMM-PublicTransportHafas", "MMM-CalendarExt2"]   // optional
  }
}
```

`hideModules` nennt Module, die ausgeblendet werden, solange das Kamerabild zu sehen ist; danach erscheinen sie wieder. Das Bild füllt die Breite der Region (`middle_center` reicht über die ganze Bildschirmbreite abzüglich des MagicMirror-Rands) und wird nie höher als der Bildschirm.

Eigenen DoorBird-Benutzer für den Spiegel anlegen (Recht „Immer Live sehen“, kein Türöffner).

## HD-Stream über go2rtc (optional)

Der MJPEG-Stream ist niedrig aufgelöst. Den HD-Stream liefert die Türstation nur als RTSP/H.264, das der Browser nicht direkt abspielt. go2rtc übersetzt ihn auf dem Pi. Es verbindet sich nur mit der Kamera, solange das Modul den Player anzeigt; zwischen zwei Klingeln läuft kein Stream.

An der D21x per VLC bestätigt ist 720p. Die 1080p-Pfade (Port 8557 und 554) liefern dort kein Bild:

```
rtsp://USER:PASSWORD@192.168.1.101:8557/mpeg/720p/media.amp
```

Installation auf dem Pi (32-Bit-OS; bei 64 Bit `go2rtc_linux_arm64`):

```sh
mkdir -p ~/go2rtc && cd ~/go2rtc
curl -L -o go2rtc https://github.com/AlexxIT/go2rtc/releases/latest/download/go2rtc_linux_arm
chmod +x go2rtc
cp ~/MagicMirror/modules/MMM-DoorBird/go2rtc/go2rtc.yaml.example go2rtc.yaml
chmod 600 go2rtc.yaml
nano go2rtc.yaml        # USER, PASSWORD und IP eintragen
sudo cp ~/MagicMirror/modules/MMM-DoorBird/go2rtc/go2rtc.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now go2rtc
systemctl status go2rtc --no-pager
```

Dann in der Modul-Config ergänzen und MagicMirror neu starten:

```js
go2rtcUrl: "http://localhost:1984",
```

Ohne `go2rtcUrl` nutzt das Modul weiter MJPEG. Weitere Optionen: `go2rtcStream` (Standard `"doorbird"`), `go2rtcMode` (Standard `"webrtc,mse"`), `aspectRatio` (Standard `"16 / 9"`).

Hinweise:

- go2rtc lauscht nur auf `127.0.0.1`. Das Bild erscheint deshalb nur auf dem Spiegel selbst, nicht wenn man die MagicMirror-Seite von einem anderen Rechner öffnet.
- Kontrolle: `curl -s http://localhost:1984/api/streams` auf dem Pi zeigt die aktiven Verbindungen; im Ruhezustand sollte beim Stream kein Producer verbunden sein.
- Ruckelt das Bild auf dem Pi, in `go2rtc.yaml` auf die Standard-Stream-Zeile wechseln und `sudo systemctl restart go2rtc`.

## Auslöser

Das Modul bringt eigene URLs mit (`node_helper.js`), MMM-Remote-Control ist nicht nötig:

- `GET http://IP_SPIEGEL:8080/doorbird/ring?apiKey=KEY`: Stream anzeigen
- `GET http://IP_SPIEGEL:8080/doorbird/hide?apiKey=KEY`: vorzeitig ausblenden

Der `apiKey` aus der Modul-Config ist Pflicht. Statt als Query-Parameter geht er auch als Header (`X-API-Key: KEY` oder `Authorization: Bearer KEY`). Antworten: 401 bei falschem oder fehlendem Key, 403 wenn kein Key konfiguriert ist.

Zusätzlich in `config.js` `address: "0.0.0.0"` setzen und die IP des Aufrufers in `ipWhitelist` aufnehmen (`[]` erlaubt alle).

Home Assistant (Key im Header, damit er nicht in URLs und Logs landet):

```yaml
rest_command:
  mirror_doorbird:
    url: "http://IP_SPIEGEL:8080/doorbird/ring"
    headers:
      X-API-Key: !secret mirror_doorbird_key
```

Dazu eine Automation, die beim DoorBird-Klingel-Event `rest_command.mirror_doorbird` aufruft. Alternativ die URL mit `?apiKey=KEY` direkt in der DoorBird-App unter Administration → HTTP(S)-Aufrufe hinterlegen und im Zeitplan dem Klingeltaster zuweisen.

Grenzen: Der Key steht im Klartext in `config.js`, und MagicMirror liefert diese Datei an jeden Client aus, den `ipWhitelist` zulässt. Der Key schützt also nur zusammen mit einer engen Whitelist. Die Verbindung ist unverschlüsseltes HTTP.

Hinweis: MMM-Remote-Control v7.0.0 verlangt MagicMirror ≥ 2.38.0 und wird auf älteren Versionen im Frontend übersprungen (die API antwortet trotzdem mit `success`).

## Notifications

Andere Module können das Modul auch per Notification steuern:

- `DOORBIRD_RING`: Stream anzeigen
- `DOORBIRD_HIDE`: vorzeitig ausblenden
