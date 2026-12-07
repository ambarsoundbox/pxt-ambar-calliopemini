// Nur für den Editor (VS Code): minimale Typen der MakeCode-Bibliotheken,
// die main.ts und test.ts verwenden. MakeCode lädt diese Datei nicht
// (sie steht nicht in pxt.json) und bringt die echten Typen selbst mit.

declare namespace serial {
    function setBaudRate(rate: number): void
    function writeString(text: string): void
    function readUntil(delimiter: string): string
    function onDataReceived(delimiters: string, body: () => void): void
}

declare namespace basic {
    function pause(ms: number): void
    function showNumber(value: number, interval?: number): void
}

declare enum Button { A = 1, B = 2, AB = 3 }

declare namespace input {
    function onButtonPressed(button: Button, body: () => void): void
}
