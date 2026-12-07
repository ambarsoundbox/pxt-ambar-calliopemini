/**
 * AMBAR Soundbox – Töne und Melodien vom Calliope mini über die serielle
 * Schnittstelle (WebSerial) an die AMBAR Soundbox senden.
 * https://ambarsoundbox.ch/
 *
 * Protokoll: "s" + Kanal (a–e) + Zahl + "e", z. B. "sa440e"
 */
//% weight=100 color=#212AD5 icon="" block="AMBAR"
//% groups=['Senden und Empfangen', 'Melodien (ABC-Notation)', 'Zurücksetzen']
namespace AMBAR {
    /**
     * Kanäle A–E
     */
    export enum Channel {
        //% block="A"
        A,
        //% block="B"
        B,
        //% block="C"
        C,
        //% block="D"
        D,
        //% block="E"
        E
    }

    /**
     * Standard-Notenlängen (entspricht "L:" in ABC)
     */
    export enum DefaultNoteLength {
        //% block="1/4"
        Quarter,
        //% block="1/16"
        Sixteenth,
        //% block="1/8"
        Eighth,
        //% block="1/2"
        Half,
        //% block="1/1"
        Whole
    }

    /**
     * Taktarten (entspricht "M:" in ABC)
     */
    export enum TimeSignature {
        //% block="4/4"
        FourFour,
        //% block="3/4"
        ThreeFour,
        //% block="2/4"
        TwoFour,
        //% block="6/8"
        SixEight,
        //% block="9/8"
        NineEight,
        //% block="12/8"
        TwelveEight
    }

    /**
     * Tonarten (entspricht "K:" in ABC)
     */
    export enum Key {
        //% block="G-Dur"
        G,
        //% block="C-Dur"
        C,
        //% block="D-Dur"
        D,
        //% block="A-Dur"
        A,
        //% block="E-Dur"
        E,
        //% block="H-Dur"
        B,
        //% block="Fis-Dur"
        FSharp,
        //% block="F-Dur"
        F,
        //% block="B-Dur"
        BFlat,
        //% block="Es-Dur"
        EFlat,
        //% block="As-Dur"
        AFlat,
        //% block="Des-Dur"
        DFlat,
        //% block="Ges-Dur"
        GFlat
    }

    // ------------------------------------------------------------------
    // Konstanten
    // ------------------------------------------------------------------
    const BAUD_RATE = 115200
    const MAX_VALUE = 20000
    const NOTE_GAP_MS = 50          // Stille zwischen zwei Noten (Artikulation)
    const START_MARKER = "s"
    const END_MARKER = "e"
    const CHANNEL_LETTERS = "abcde"
    const NUM_CHANNELS = 5
    const DUR_UNIT = 48             // Notenlängen intern in 1/48 der Standardlänge (ganzzahlig)
    const NOTE_LETTERS = "CDEFGAB"
    const NOTE_SEMITONES = [0, 2, 4, 5, 7, 9, 11]
    const MAX_RX_BUFFER = 64

    // ------------------------------------------------------------------
    // Zustand
    // ------------------------------------------------------------------
    let isSerialInitialized = false

    // Zuletzt gesendeter Wert pro Kanal (-1 = unbekannt)
    let channelValues: number[] = [-1, -1, -1, -1, -1]

    // Manuelles Tempo: Zustand pro Kanal
    let manualSource: string[] = ["", "", "", "", ""]
    let manualKey: number[] = [-1, -1, -1, -1, -1]
    let manualIndex: number[] = [0, 0, 0, 0, 0]
    let manualFreqs: number[][] = [[], [], [], [], []]

    // Empfang
    let receiverRegistered = false
    let rxBuffer = ""
    let receiveHandlers: ((value: number) => void)[] = []
    let receiveFilters: number[] = []   // -1 = alle Kanäle

    // ------------------------------------------------------------------
    // Senden und Empfangen
    // ------------------------------------------------------------------

    function initSerial(): void {
        if (!isSerialInitialized) {
            serial.setBaudRate(BAUD_RATE)
            isSerialInitialized = true
        }
    }

    /**
     * Sendet eine Zahl an die AMBAR Soundbox. Eine Zahl wird nur gesendet,
     * wenn sie sich auf diesem Kanal geändert hat.
     * @param value die Zahl, die gesendet werden soll (0–20000), eg: 440
     * @param channel der Kanal (A–E)
     */
    //% blockId=AMBAR_sendNumber
    //% block="sende Zahl %value an AMBAR auf Kanal %channel"
    //% value.min=0 value.max=20000 value.defl=440
    //% group="Senden und Empfangen" weight=100
    export function sendNumber(value: number, channel: Channel): void {
        initSerial()

        if (value < 0) value = 0
        if (value > MAX_VALUE) value = MAX_VALUE
        const rounded = Math.round(value)
        const ch = channelIndex(channel)

        if (channelValues[ch] == rounded) return   // unverändert
        channelValues[ch] = rounded

        serial.writeString(START_MARKER + CHANNEL_LETTERS.charAt(ch) + rounded + END_MARKER)
    }

    /**
     * Wird ausgeführt, wenn die AMBAR Soundbox eine Zahl sendet (auf irgendeinem Kanal).
     * @param handler Code, der mit der empfangenen Zahl ausgeführt wird
     */
    //% blockId=AMBAR_onSerialReceived
    //% block="wenn Zahl von AMBAR empfangen"
    //% draggableParameters="reporter"
    //% group="Senden und Empfangen" weight=90
    export function onSerialReceived(handler: (value: number) => void): void {
        addReceiveHandler(-1, handler)
    }

    /**
     * Wird ausgeführt, wenn die AMBAR Soundbox eine Zahl auf einem bestimmten Kanal sendet.
     * @param channel der Kanal (A–E)
     * @param handler Code, der mit der empfangenen Zahl ausgeführt wird
     */
    //% blockId=AMBAR_onReceivedOnChannel
    //% block="wenn Zahl von AMBAR auf Kanal %channel empfangen"
    //% draggableParameters="reporter"
    //% group="Senden und Empfangen" weight=85
    export function onReceivedOnChannel(channel: Channel, handler: (value: number) => void): void {
        addReceiveHandler(channelIndex(channel), handler)
    }

    function addReceiveHandler(filter: number, handler: (value: number) => void): void {
        receiveHandlers.push(handler)
        receiveFilters.push(filter)
        if (receiverRegistered) return
        receiverRegistered = true
        initSerial()
        // Nur ein einziger serieller Handler, sonst lesen sich mehrere Blöcke die Daten weg.
        serial.onDataReceived(END_MARKER, function () {
            // readUntil entfernt das Endzeichen; es wird wieder angehängt, weil "e"
            // auch der Buchstabe für Kanal E ist ("se440e").
            rxBuffer += serial.readUntil(END_MARKER) + END_MARKER
            processRxBuffer()
        })
    }

    function processRxBuffer(): void {
        while (true) {
            const start = rxBuffer.indexOf(START_MARKER)
            if (start < 0) {
                rxBuffer = ""
                return
            }
            if (start > 0) rxBuffer = rxBuffer.substr(start)
            if (rxBuffer.length < 2) return

            const ch = CHANNEL_LETTERS.indexOf(rxBuffer.charAt(1))
            if (ch < 0) {
                rxBuffer = rxBuffer.substr(1)
                continue
            }

            let j = 2
            while (j < rxBuffer.length && isDigit(rxBuffer.charAt(j))) j++
            if (j >= rxBuffer.length) {
                // Paket noch unvollständig – auf weitere Daten warten
                if (rxBuffer.length > MAX_RX_BUFFER) rxBuffer = ""
                return
            }
            if (j == 2 || rxBuffer.charAt(j) != END_MARKER) {
                rxBuffer = rxBuffer.substr(1)
                continue
            }

            const value = parseInt(rxBuffer.substr(2, j - 2))
            rxBuffer = rxBuffer.substr(j + 1)
            dispatch(ch, value)
        }
    }

    function dispatch(ch: number, value: number): void {
        for (let k = 0; k < receiveHandlers.length; k++) {
            const filter = receiveFilters[k]
            if (filter < 0 || filter == ch) {
                const h = receiveHandlers[k]
                h(value)
            }
        }
    }

    // ------------------------------------------------------------------
    // Melodien (ABC-Notation)
    // ------------------------------------------------------------------

    /**
     * Spielt eine Melodie in ABC-Notation ab und sendet die Frequenzen an AMBAR.
     * Unterstützt: Noten A–G/a–g, Pausen z, Oktaven ' und ,  Vorzeichen ^ (Kreuz), _ (Be), = (Auflösung),
     * Längen (A2, A/2, A3/2, A/), Wiederholungen |: :| mit [1 [2, Bindebögen -, Triolen (3, punktierte Rhythmen > <.
     * @param channel der Kanal (A–E)
     * @param timeSignature die Taktart
     * @param key die Tonart
     * @param defaultNoteLength die Standard-Notenlänge
     * @param tempo Tempo in Schlägen pro Minute (Viertel; bei 6/8, 9/8, 12/8 punktierte Viertel)
     * @param notes die Noten in ABC-Notation
     */
    //% blockId=AMBAR_playABCNotation
    //% block="spiele ABC-Notation auf Kanal %channel Taktart %timeSignature Tonart %key Standard-Notenlänge %defaultNoteLength Tempo %tempo Noten %notes"
    //% tempo.min=60 tempo.max=200 tempo.defl=120
    //% timeSignature.defl=AMBAR.TimeSignature.FourFour
    //% key.defl=AMBAR.Key.G
    //% defaultNoteLength.defl=AMBAR.DefaultNoteLength.Quarter
    //% notes.defl="|:GABc dedB|dedB dedB|c2ec B2dB|c2A2 A2BA|GABc dedB|dedB dedB|c2ec B2dB|A2F2 G4:||:g2gf gdBd|g2f2 e2d2|c2ec B2dB|c2A2 A2df|g2gf g2Bd|g2f2 e2d2|c2ec B2dB|A2F2 G4:|"
    //% inlineInputMode=external
    //% group="Melodien (ABC-Notation)" weight=80
    export function playABCNotation(channel: Channel, timeSignature: TimeSignature, key: Key, defaultNoteLength: DefaultNoteLength, tempo: number, notes: string): void {
        initSerial()
        if (!notes || notes.length == 0) return
        if (tempo < 60) tempo = 60
        if (tempo > 200) tempo = 200

        const freqs: number[] = []
        const durs: number[] = []
        parseABC(notes, key, freqs, durs)

        // Dauer der Standard-Notenlänge in ms
        const unitMs = quarterDuration(tempo, timeSignature) * defaultNoteInQuarters(defaultNoteLength)

        for (let k = 0; k < freqs.length; k++) {
            const ms = Math.round(unitMs * durs[k] / DUR_UNIT)
            if (freqs[k] > 0) {
                const gap = Math.min(NOTE_GAP_MS, Math.floor(ms / 4))
                forceSend(freqs[k], channel)
                basic.pause(ms - gap)
                sendNumber(0, channel)
                basic.pause(gap)
            } else {
                sendNumber(0, channel)
                basic.pause(ms)
            }
        }
        sendNumber(0, channel)
    }

    /**
     * Manuelles Tempo: spielt bei jedem Aufruf die nächste Note der Melodie.
     * Nach der letzten Note wird der Ton beendet und die Melodie beginnt von vorne.
     * Jeder Kanal merkt sich seine eigene Position.
     * @param channel der Kanal (A–E)
     * @param key die Tonart
     * @param notes die Noten in ABC-Notation
     */
    //% blockId=AMBAR_playABCManualTempo
    //% block="spiele nächste Note (manuelles Tempo) auf Kanal %channel Tonart %key Noten %notes"
    //% key.defl=AMBAR.Key.G
    //% notes.defl="|:GABc dedB|dedB dedB|c2ec B2dB|c2A2 A2BA|GABc dedB|dedB dedB|c2ec B2dB|A2F2 G4:||:g2gf gdBd|g2f2 e2d2|c2ec B2dB|c2A2 A2df|g2gf g2Bd|g2f2 e2d2|c2ec B2dB|A2F2 G4:|"
    //% inlineInputMode=external
    //% group="Melodien (ABC-Notation)" weight=70
    export function playABCManualTempo(channel: Channel, key: Key, notes: string): void {
        initSerial()
        if (!notes || notes.length == 0) return
        const ch = channelIndex(channel)

        // Neue Melodie oder Tonart: neu einlesen und von vorne beginnen
        if (manualSource[ch] != notes || manualKey[ch] != key) {
            const freqs: number[] = []
            const durs: number[] = []
            parseABC(notes, key, freqs, durs)
            manualFreqs[ch] = freqs
            manualSource[ch] = notes
            manualKey[ch] = key
            manualIndex[ch] = 0
        }

        const freqs = manualFreqs[ch]
        if (freqs.length == 0) return

        if (manualIndex[ch] >= freqs.length) {
            // Ende erreicht: Ton aus, nächster Aufruf beginnt von vorne
            manualIndex[ch] = 0
            sendNumber(0, channel)
            return
        }

        const f = freqs[manualIndex[ch]]
        manualIndex[ch]++
        if (f > 0) forceSend(f, channel)   // gleiche Note zweimal hintereinander: erneut senden
        else sendNumber(0, channel)        // Pause
    }

    /**
     * Beendet den Ton auf einem Kanal (sendet 0).
     * @param channel der Kanal (A–E)
     */
    //% blockId=AMBAR_stopABCTone
    //% block="Ton beenden auf Kanal %channel"
    //% group="Melodien (ABC-Notation)" weight=60
    export function stopABCTone(channel: Channel): void {
        initSerial()
        forceSend(0, channel)
    }

    // ------------------------------------------------------------------
    // Zurücksetzen
    // ------------------------------------------------------------------

    /**
     * Setzt das manuelle Tempo auf allen Kanälen an den Anfang der Melodie zurück.
     */
    //% blockId=AMBAR_resetManualTempo
    //% block="manuelles Tempo zurücksetzen"
    //% group="Zurücksetzen" weight=50
    export function resetManualTempo(): void {
        for (let i = 0; i < NUM_CHANNELS; i++) manualIndex[i] = 0
    }

    /**
     * Vergisst den zuletzt gesendeten Wert eines Kanals,
     * sodass der nächste Wert sicher gesendet wird.
     * @param channel der Kanal (A–E)
     */
    //% blockId=AMBAR_resetChannel
    //% block="Kanal %channel zurücksetzen"
    //% group="Zurücksetzen" weight=40
    export function resetChannel(channel: Channel): void {
        channelValues[channelIndex(channel)] = -1
    }

    /**
     * Vergisst die zuletzt gesendeten Werte aller Kanäle.
     */
    //% blockId=AMBAR_resetAllChannels
    //% block="alle Kanäle zurücksetzen"
    //% group="Zurücksetzen" weight=35
    export function resetAllChannels(): void {
        for (let i = 0; i < NUM_CHANNELS; i++) channelValues[i] = -1
    }

    // ------------------------------------------------------------------
    // Hilfsfunktionen
    // ------------------------------------------------------------------

    function channelIndex(channel: Channel): number {
        const ch = channel as number
        return (ch >= 0 && ch < NUM_CHANNELS) ? ch : 0
    }

    // Sendet auch dann, wenn der Wert gleich ist wie der zuletzt gesendete
    function forceSend(value: number, channel: Channel): void {
        channelValues[channelIndex(channel)] = -1
        sendNumber(value, channel)
    }

    function isDigit(c: string): boolean {
        return c.length > 0 && c >= "0" && c <= "9"
    }

    // Dauer einer Viertelnote in ms. In zusammengesetzten Taktarten (6/8, 9/8, 12/8)
    // zählt das Tempo punktierte Viertel.
    function quarterDuration(tempo: number, timeSignature: TimeSignature): number {
        const beat = 60000 / tempo
        switch (timeSignature) {
            case TimeSignature.SixEight:
            case TimeSignature.NineEight:
            case TimeSignature.TwelveEight:
                return beat * 2 / 3
            default:
                return beat
        }
    }

    function defaultNoteInQuarters(len: DefaultNoteLength): number {
        switch (len) {
            case DefaultNoteLength.Whole: return 4
            case DefaultNoteLength.Half: return 2
            case DefaultNoteLength.Eighth: return 0.5
            case DefaultNoteLength.Sixteenth: return 0.25
            default: return 1
        }
    }

    // Noten, die in der Tonart ein Vorzeichen tragen
    function keySignature(key: Key): string {
        switch (key) {
            case Key.G: return "F"
            case Key.D: return "FC"
            case Key.A: return "FCG"
            case Key.E: return "FCGD"
            case Key.B: return "FCGDA"
            case Key.FSharp: return "FCGDAE"
            case Key.F: return "B"
            case Key.BFlat: return "BE"
            case Key.EFlat: return "BEA"
            case Key.AFlat: return "BEAD"
            case Key.DFlat: return "BEADG"
            case Key.GFlat: return "BEADGC"
            default: return ""
        }
    }

    function isSharpKey(key: Key): boolean {
        return key == Key.G || key == Key.D || key == Key.A ||
            key == Key.E || key == Key.B || key == Key.FSharp
    }

    // letterIndex: 0–6 für C–H, octave: 4 = eingestrichene Oktave (C = 261.63 Hz)
    function pitchToFrequency(letterIndex: number, octave: number, semitones: number): number {
        const midi = 12 * (octave + 1) + NOTE_SEMITONES[letterIndex] + semitones
        return Math.round(440 * Math.pow(2, (midi - 69) / 12))
    }

    // --- ABC-Parser ---------------------------------------------------
    // Liest die ganze Melodie in zwei Listen ein: Frequenz (0 = Pause) und
    // Länge (in DUR_UNIT-Einheiten der Standard-Notenlänge). Wiederholungen
    // werden dabei ausgeschrieben.

    let pSrc = ""
    let pPos = 0

    function peek(offset: number): string {
        const j = pPos + offset
        return j < pSrc.length ? pSrc.charAt(j) : ""
    }

    function readNumber(defaultValue: number): number {
        let n = 0
        let found = false
        while (pPos < pSrc.length && isDigit(pSrc.charAt(pPos))) {
            n = n * 10 + (pSrc.charCodeAt(pPos) - 48)
            pPos++
            found = true
        }
        return found ? n : defaultValue
    }

    // "2" = doppelt, "/2" oder "/" = halb, "//" = viertel, "3/2" = punktiert
    function readDuration(): number {
        const num = readNumber(1)
        let den = 1
        while (peek(0) == "/") {
            pPos++
            den *= isDigit(peek(0)) ? readNumber(2) : 2
        }
        if (den == 0) den = 1
        return Math.max(1, Math.round(num * DUR_UNIT / den))
    }

    function skipUntil(c: string): void {
        pPos++
        while (pPos < pSrc.length && pSrc.charAt(pPos) != c) pPos++
        pPos++
    }

    function parseABC(notes: string, key: Key, freqs: number[], durs: number[]): void {
        pSrc = notes
        pPos = 0
        const sig = keySignature(key)
        const sigShift = isSharpKey(key) ? 1 : -1

        // Vorzeichen im aktuellen Takt (gelten bis zum Taktstrich)
        let barNotes: number[] = []
        let barShifts: number[] = []

        let repeatStart = 0
        let ending1Start = -1
        let inChord = 0          // 0 = kein Akkord, 1 = erste Note erwartet, 2 = weitere Noten ignorieren
        let tie = false
        let nextFactor = 1       // für punktierte Rhythmen > <
        let tupletLeft = 0
        let tupletFactor = 1

        while (pPos < pSrc.length) {
            const c = pSrc.charAt(pPos)

            if (c == "|") {
                barNotes = []
                barShifts = []
                pPos++
                if (peek(0) == ":") {
                    pPos++
                    repeatStart = freqs.length
                    ending1Start = -1
                } else if (isDigit(peek(0))) {
                    if (readNumber(0) == 1) ending1Start = freqs.length
                }
                continue
            }
            if (c == ":") {
                // Ende einer Wiederholung (":|", "::", ":|:")
                pPos++
                barNotes = []
                barShifts = []
                const end = ending1Start >= 0 ? ending1Start : freqs.length
                for (let k = repeatStart; k < end; k++) {
                    freqs.push(freqs[k])
                    durs.push(durs[k])
                }
                repeatStart = freqs.length
                ending1Start = -1
                if (peek(0) == ":") pPos++   // "::" = Ende und gleich neuer Anfang
                continue
            }
            if (c == "[") {
                if (isDigit(peek(1))) {           // Wiederholungsende [1 [2
                    pPos++
                    if (readNumber(0) == 1) ending1Start = freqs.length
                } else if (peek(2) == ":") {      // Inline-Feld wie [K:D]
                    skipUntil("]")
                } else {                          // Akkord: nur die erste Note wird gespielt
                    inChord = 1
                    pPos++
                }
                continue
            }
            if (c == "]") {
                pPos++
                if (inChord != 0) {
                    // Länge nach dem Akkord, z. B. [ACE]2
                    const m = readDuration()
                    if (inChord == 2 && m != DUR_UNIT) {
                        const lastIdx = durs.length - 1
                        durs[lastIdx] = Math.max(1, Math.round(durs[lastIdx] * m / DUR_UNIT))
                    }
                    inChord = 0
                }
                continue
            }
            if (c == "\"") { skipUntil("\""); continue }   // Akkordsymbole, Text
            if (c == "!") { skipUntil("!"); continue }     // Verzierungen
            if (c == "{") { skipUntil("}"); continue }     // Vorschläge
            if (c == "-") { tie = true; pPos++; continue }
            if (c == "(") {
                pPos++
                if (isDigit(peek(0))) {
                    const p = readNumber(3)
                    const q = (p == 2 || p == 4 || p == 8) ? 3 : 2
                    tupletLeft = p
                    tupletFactor = q / p
                }
                continue
            }
            if (c == ">" || c == "<") {
                let n = 0
                while (peek(0) == c) { n++; pPos++ }
                const shortF = 1 / Math.pow(2, n)
                const longF = 2 - shortF
                if (durs.length > 0) {
                    const last = durs.length - 1
                    durs[last] = Math.round(durs[last] * (c == ">" ? longF : shortF))
                }
                nextFactor = c == ">" ? shortF : longF
                continue
            }

            // --- Note oder Pause ---
            let shift = 0
            let hasAccidental = false
            while (true) {
                const a = peek(0)
                if (a == "^") { shift++; hasAccidental = true }
                else if (a == "_") { shift--; hasAccidental = true }
                else if (a == "=") { shift = 0; hasAccidental = true }
                else break
                pPos++
            }

            const letter = peek(0)
            const isRest = letter == "z" || letter == "Z" || letter == "x"
            let letterIndex = NOTE_LETTERS.indexOf(letter)
            let octave = 4
            if (letterIndex < 0) {
                letterIndex = "cdefgab".indexOf(letter)
                octave = 5
            }
            if (!isRest && letterIndex < 0) {
                pPos++          // unbekanntes Zeichen (Leerzeichen, Zeilenumbruch …) überspringen
                continue
            }
            pPos++

            let freq = 0
            if (!isRest) {
                // "#" direkt nach der Note (nicht ABC-Standard, aus Kompatibilitätsgründen)
                if (!hasAccidental && peek(0) == "#") {
                    shift = 1
                    hasAccidental = true
                    pPos++
                }
                while (peek(0) == "'" || peek(0) == ",") {
                    octave += peek(0) == "'" ? 1 : -1
                    pPos++
                }

                const noteId = octave * 7 + letterIndex
                const barIdx = barNotes.indexOf(noteId)
                if (hasAccidental) {
                    if (barIdx >= 0) barShifts[barIdx] = shift
                    else { barNotes.push(noteId); barShifts.push(shift) }
                } else if (barIdx >= 0) {
                    shift = barShifts[barIdx]
                } else if (sig.indexOf(NOTE_LETTERS.charAt(letterIndex)) >= 0) {
                    shift = sigShift
                }
                freq = pitchToFrequency(letterIndex, octave, shift)
            }

            let dur = readDuration()
            if (nextFactor != 1) {
                dur = Math.round(dur * nextFactor)
                nextFactor = 1
            }
            if (tupletLeft > 0) {
                dur = Math.round(dur * tupletFactor)
                tupletLeft--
            }
            if (dur < 1) dur = 1

            if (inChord == 2) continue
            if (inChord == 1) inChord = 2

            const last = freqs.length - 1
            if (tie && last >= 0 && freqs[last] == freq) {
                durs[last] += dur
            } else {
                freqs.push(freq)
                durs.push(dur)
            }
            tie = false
        }
    }
}
