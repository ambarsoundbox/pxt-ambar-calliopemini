![AMBAR Soundbox](icon.png)

# AMBAR Soundbox für den Calliope mini

Mit dieser Erweiterung sendet der Calliope mini Zahlen, Töne und ganze Melodien
über die serielle Schnittstelle (WebSerial) an die [AMBAR Soundbox](https://ambarsoundbox.ch/) –
und empfängt Zahlen von ihr.

## Als Erweiterung verwenden

1. Öffne [makecode.calliope.cc](https://makecode.calliope.cc/) und erstelle ein neues Projekt.
2. Klicke im Zahnrad-Menü auf **Erweiterungen**.
3. Suche nach **AMBAR** oder gib diese Adresse ein:
   `https://github.com/ambarsoundbox/pxt-ambar-calliopemini`
4. Die Blöcke erscheinen in der blauen Kategorie **AMBAR**.

## Blöcke

### Senden und Empfangen

* **sende Zahl … an AMBAR auf Kanal …** – sendet eine Zahl (0–20000) auf Kanal A–E.
  Eine Zahl wird nur gesendet, wenn sie sich geändert hat.
* **wenn Zahl von AMBAR empfangen** – wird ausgeführt, wenn die Soundbox eine Zahl schickt.
* **wenn Zahl von AMBAR auf Kanal … empfangen** – dasselbe, aber nur für einen Kanal.

```blocks
input.onButtonPressed(Button.A, function () {
    AMBAR.sendNumber(440, AMBAR.Channel.A)
})
AMBAR.onSerialReceived(function (value) {
    basic.showNumber(value)
})
```

### Melodien (ABC-Notation)

* **spiele ABC-Notation …** – spielt eine Melodie mit Taktart, Tonart, Standard-Notenlänge und Tempo.
* **spiele nächste Note (manuelles Tempo) …** – spielt bei jedem Aufruf die nächste Note,
  z. B. bei jedem Tastendruck. Jeder Kanal merkt sich seine eigene Position.
* **Ton beenden auf Kanal …** – sendet 0.

```blocks
input.onButtonPressed(Button.A, function () {
    AMBAR.playABCManualTempo(AMBAR.Channel.A, AMBAR.Key.C, "CDEF G2G2|AAAA G4|")
})
input.onButtonPressed(Button.B, function () {
    AMBAR.playABCNotation(AMBAR.Channel.B, AMBAR.TimeSignature.FourFour, AMBAR.Key.G, AMBAR.DefaultNoteLength.Quarter, 120, "|:GABc dedB:|")
})
```

Unterstützte ABC-Notation:

| Schreibweise | Bedeutung |
|---|---|
| `C D E F G A B` | Noten ab dem eingestrichenen C (C = 262 Hz) |
| `c d e f g a b` | eine Oktave höher |
| `c'` / `C,` | eine weitere Oktave höher / tiefer |
| `^F` `_B` `=F` | Kreuz, Be, Auflösungszeichen (gelten bis zum Taktstrich) |
| `A2` `A/2` `A/` `A3/2` | doppelt, halb, halb, punktiert |
| `z` | Pause |
| `\|:` … `:\|`, `[1` `[2` | Wiederholung mit 1. und 2. Schluss |
| `C2-C` | Bindebogen |
| `A>B` `A<B` | punktierter Rhythmus |
| `(3CDE` | Triole |
| `[CEG]` | Akkord (gespielt wird die erste Note) |

Das Tempo zählt Viertel; bei 6/8, 9/8 und 12/8 zählt es punktierte Viertel.

### Zurücksetzen

* **manuelles Tempo zurücksetzen** – alle Melodien beginnen wieder von vorne.
* **Kanal … zurücksetzen** / **alle Kanäle zurücksetzen** – der nächste Wert wird sicher gesendet,
  auch wenn er gleich ist wie der letzte.

## Protokoll

Jede Zahl wird als `s` + Kanal (`a`–`e`) + Zahl + `e` übertragen, z. B. `sa440e` (115200 Baud).

## Lizenz

MIT

#### Metadaten (für Suche und Darstellung)

* for PXT/calliopemini
<script src="https://makecode.com/gh-pages-embed.js"></script><script>makeCodeRender("{{ site.makecode.home_url }}", "{{ site.github.owner_name }}/{{ site.github.repository_name }}");</script>
