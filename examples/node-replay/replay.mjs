// Simulates a short session, stores it as JSON and scores it again from the stored
// events. A server can use the same step to check a result a browser sent.
import { createTypingSession, editFromText, replaySession, sessionStatistics } from "@sparowtype/core";

let time = 0;
const session = createTypingSession({ text: "steady hands", clock: { now: () => time, wallNow: () => Date.now() } });
for (const value of ["s", "st", "stx", "st", "ste", "stea", "stead", "steady", "steady ", "steady h", "steady ha", "steady han", "steady hand", "steady hands"]) {
  session.input(editFromText(session.currentText, value));
  time += 150;
}
const stored = JSON.parse(JSON.stringify(session.result));
const { metrics } = replaySession(stored.configuration, stored.events, stored.elapsedMs, { finiteFinal: true });
console.log(sessionStatistics(stored));
console.log("Replay gives the same speed:", metrics.wpm === stored.metrics.wpm);
