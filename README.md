# MMM-DoorBird

MagicMirror²-Modul: zeigt den DoorBird-Livestream (MJPEG), sobald geklingelt wird, und blendet ihn nach `duration` Sekunden wieder aus.

Status: ungetestet gegen die echte Türstation.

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
  config: { host: "192.168.x.x", user: "…", password: "…", duration: 60 }
}
```

Eigenen DoorBird-Benutzer für den Spiegel anlegen (Recht „Immer Live sehen“, kein Türöffner).

## Auslöser

Benötigt `MMM-Remote-Control`. In `config.js` `address: "0.0.0.0"` setzen und die IP des Aufrufers in `ipWhitelist` aufnehmen.

Home Assistant:

```yaml
rest_command:
  mirror_doorbird:
    url: "http://IP_SPIEGEL:8080/remote?action=NOTIFICATION&notification=DOORBIRD_RING"
```

Dazu eine Automation, die beim DoorBird-Klingel-Event `rest_command.mirror_doorbird` aufruft. Alternativ dieselbe URL direkt in der DoorBird-App unter Administration → HTTP(S)-Aufrufe hinterlegen und im Zeitplan dem Klingeltaster zuweisen.

## Notifications

- `DOORBIRD_RING`: Stream anzeigen
- `DOORBIRD_HIDE`: vorzeitig ausblenden
