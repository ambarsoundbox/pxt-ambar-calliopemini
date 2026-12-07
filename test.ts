// Tests für die AMBAR-Erweiterung (werden nicht mit der Erweiterung ausgeliefert)
AMBAR.sendNumber(440, AMBAR.Channel.A)
AMBAR.sendNumber(440, AMBAR.Channel.A)   // unverändert: wird nicht erneut gesendet
AMBAR.resetChannel(AMBAR.Channel.A)
AMBAR.resetAllChannels()

AMBAR.onSerialReceived(function (value) {
    basic.showNumber(value)
})
AMBAR.onReceivedOnChannel(AMBAR.Channel.E, function (value) {
    basic.showNumber(value)
})

AMBAR.playABCNotation(AMBAR.Channel.B, AMBAR.TimeSignature.SixEight, AMBAR.Key.D,
    AMBAR.DefaultNoteLength.Eighth, 100, "|:A>Bc [DF]2 ^c/d/e:|[1 z2 :|[2 (3gfe d2|")

input.onButtonPressed(Button.A, function () {
    AMBAR.playABCManualTempo(AMBAR.Channel.C, AMBAR.Key.C, "CDEF G2G2|AAAA G4|")
})
input.onButtonPressed(Button.B, function () {
    AMBAR.stopABCTone(AMBAR.Channel.C)
    AMBAR.resetManualTempo()
})
