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
