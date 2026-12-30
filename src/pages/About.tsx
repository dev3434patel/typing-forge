import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";
export default function About() {
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-3xl space-y-8">
        <div>
          <p className="eyebrow">About SparowTyping</p>
          <h1 className="text-4xl font-semibold mt-3">
            A clearer way to improve.
          </h1>
          <p className="text-muted-foreground leading-relaxed mt-4">
            SparowTyping brings focused tests, adaptive lessons, coding practice
            and races into one workspace. Your progress comes from the
            characters you actually type.
          </p>
        </div>
        <section className="panel p-6">
          <h2 className="text-xl font-medium mb-4">What your results mean</h2>
          <dl className="space-y-5 text-sm leading-relaxed">
            {[
              [
                "WPM",
                "The letters of correct words ÷ 5 ÷ minutes, spaces included. In a timed test the right letters of the last, unfinished word count too. Code counts correct letters and is compared separately.",
              ],
              [
                "Input accuracy",
                "Right keys ÷ all keys typed × 100. Correcting a mistake improves the final text, but the mistake still counts here. Deleting is not counted as typing.",
              ],
              [
                "Raw WPM and speed with corrected letters",
                "Raw WPM counts the letters left in the text, also wrong ones. The other number counts every letter you typed, also those you deleted later. Both use the whole active duration.",
              ],
              [
                "Final text accuracy",
                "How much of the finished text is right, after your corrections. Extra letters count as wrong.",
              ],
              [
                "Consistency & burst",
                "Consistency says how even your speed was from second to second, pauses included. It needs at least five seconds and five keys. Burst is your fastest five seconds. A dash means the test was too short to say.",
              ],
              [
                "Fair comparisons",
                "A personal best is only compared with tests of the same kind: same length, language, keyboard layout, rules and help. Tests with a pause, a repeated text or help are marked. Older tests keep the way they were counted then.",
              ],
            ].map(([term, meaning]) => (
              <div key={term}>
                <dt className="font-medium mb-1">{term}</dt>
                <dd className="text-muted-foreground">{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className="text-xl font-medium mb-3">Privacy & account features</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Without an account, everything stays in this browser. With an account,
            your results are copied to it, and sent again later if the
            connection fails. Your own texts and free writing are not copied without
            your consent. A result enters the public ranking only after the
            server has checked it. The check finds numbers that do not fit; it cannot
            tell who typed. The single keys of a test are kept for 90 days. You can save
            your results as a file in Settings and delete them in your profile.
          </p>
        </section>
        <LazyAdSlot placement="inContent" />
        <section>
          <h2 className="text-xl font-medium mb-3">Comparing typing tools</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Monkeytype, Keybr and SparowTyping use different scoring rules. Keybr
            counts one mistake for each letter of the text; SparowTyping counts
            every wrong key, also repeated and corrected ones. Consistency is
            worked out differently from Monkeytype too. To compare fairly, use the
            same length, language, text and rules, and do not compare a text you
            have practised with one you see for the first time.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground mt-3">
            In precision mode the test waits until you press the right key; the
            mistake still counts. The result page can show the full sum, each
            word and a replay of your typing. Keyboard Lab shows which keys reach
            the browser. It cannot find a broken switch or name your keyboard
            model.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-medium mb-3">Content & accessibility</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The keyboard on the screen is only a picture to look at: what you type
            depends on the layout set on your computer. Other scripts, input
            methods and right-to-left text work too; how they look depends on the
            fonts of your device. Animations stay off if your device asks for
            less motion. Every menu and test can be used with the keyboard alone.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-medium mb-3">Open source</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            SparowTyping is open source under the MIT license. You can{" "}
            <a
              className="underline hover:text-foreground"
              href="https://github.com/dev3434patel/typing-forge"
            >
              read the code, report a problem or contribute on GitHub
            </a>
            .
          </p>
        </section>
      </main>
      <Footer />
    </div>
  );
}
