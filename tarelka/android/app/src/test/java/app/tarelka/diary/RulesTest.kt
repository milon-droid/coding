package app.tarelka.diary

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RulesTest {
    @Test fun words() {
        assertEquals("next", Ears.command("дальше", "дальше")); assertEquals("pause", Ears.command("стоп", "ну стоп")); assertEquals("left", Ears.command("сколько осталось", "сколько осталось"))
        assertNull(Ears.command("дальше", "давай дальше поговорим о работе")); assertNull(Ears.command("дальше", "")); assertNull(Ears.command("банан", "банан"))
    }
    @Test fun sitting() {
        val h = 3_600_000L; val now = 100 * h
        fun due(moved: Long = now - 3 * h, last: Long = 0, sent: Int = 0, busy: Boolean = false, hand: Boolean = true, clock: Int = 15 * 60) = Desk.due(now, moved, last, sent, busy, hand, clock, 7 * 60, 23 * 60)
        assertTrue(due()); assertFalse(due(moved = now - h)); assertFalse(due(last = now - h)); assertFalse(due(sent = 3)); assertFalse(due(busy = true)); assertFalse(due(hand = false))
        assertFalse(due(clock = 2 * 60)); assertFalse(due(clock = 22 * 60 + 30)); assertFalse(due(clock = 7 * 60 + 20))
        // ложится за полночь
        assertTrue(Desk.due(now, now - 3 * h, 0, 0, false, true, 23 * 60 + 30, 9 * 60, 2 * 60))
    }
}
