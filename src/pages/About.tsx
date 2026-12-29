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
                "Correct retained characters as a percentage of processed target characters and extra characters. This is separate from input accuracy.",
              ],
              [
                "Consistency & burst",
                "Consistency summarizes the variation in one-second attempt-rate buckets, including idle time. It needs at least five seconds and five attempts. Burst is the highest complete five-second window. A dash means insufficient evidence.",
              ],
              [
                "Fair comparisons",
                "Personal bests compare the same metrics version, mode, duration, language, layout, scoring policy and assistance settings. Paused, repeated and assisted practice is identified. Legacy results keep their original definitions.",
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
            Guest practice works locally. Signed-in public-corpus sessions can
            enter a retryable account queue. Custom text and free writing require
            explicit consent to upload. Public ranking requires validated session
            evidence and a configured backend. The check finds numbers that do not fit; it cannot tell who typed. The single keys of a test are kept for 90 days. Use Preferences to export your local history
            and Account to manage account data.
          </p>
        </section>
        <LazyAdSlot placement="inContent" />
        <section>
          <h2 className="text-xl font-medium mb-3">Comparing typing tools</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Monkeytype, Keybr and SparowTyping use different scoring rules. Keybr’s
            lesson accuracy marks errors at accepted target positions; SparowTyping’s
            input accuracy counts every key, also repeated and corrected mistakes. SparowTyping’s consistency formula also differs from
            Monkeytype’s. Compare the same duration, language, passage and
            correction policy, and keep repeated practice separate from
            unseen-text benchmarks.
          </p>
          <p className="text-sm leading-relaxed text-muted-foreground mt-3">
            Use precision mode to wait at a wrong character without removing its
            accuracy cost. Results can show the exact arithmetic, word credits
            and recorded edit replay. Keyboard Lab checks observed browser input
            and optional layout information; it cannot diagnose switches,
            identify your keyboard model or prove typing skill.
          </p>
        </section>
        <section>
          <h2 className="text-xl font-medium mb-3">Content & accessibility</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Curated language packs include source and revision metadata. The
            virtual keyboard is a visual reference; physical input follows your
            operating system’s layout. Native scripts support composed input and
            right-to-left text. Display quality depends on available script
            fonts. Reduced motion follows your device setting. All navigation
            and test controls are accessible with a keyboard.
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
