import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { PageGuide } from "@/components/layout/PageGuide";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";

const LEVELS = [
  { range: "Under 25 WPM", label: "Beginner", note: "Still looking for keys. Accuracy first; lessons help most here." },
  { range: "25 to 40 WPM", label: "Everyday", note: "Typical for people who type now and then." },
  { range: "40 to 55 WPM", label: "Average", note: "Where most office typists sit. A 136-million-keystroke study found 52 WPM on average." },
  { range: "55 to 70 WPM", label: "Above average", note: "Comfortable for writing-heavy work." },
  { range: "70 to 100 WPM", label: "Fast", note: "Usually touch typists who keep their eyes on the screen." },
  { range: "Over 100 WPM", label: "Expert", note: "Competitive typists. The fastest people in the study reached about 120 WPM." },
];

export default function AverageTypingSpeed() {
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-4xl space-y-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold">Average typing speed</h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
            Most people type between 35 and 55 words per minute. In a study of 168,000 volunteers and 136 million keystrokes, the average was 52 WPM and the fastest typists reached about 120 WPM.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link className="forge-button" to="/1-minute-typing-test">Take a 1 minute test</Link>
            <Link className="forge-button-secondary" to="/games">Play typing games</Link>
          </div>
        </div>
        <section className="panel p-5 sm:p-7" aria-labelledby="levels-title">
          <h2 id="levels-title" className="text-xl font-medium">Typing speed levels</h2>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="py-2 pr-3 sm:pr-4 font-medium">Speed</th>
                <th className="py-2 pr-3 sm:pr-4 font-medium">Level</th>
                <th className="py-2 font-medium">What it looks like</th>
              </tr>
            </thead>
            <tbody>
              {LEVELS.map((level) => (
                <tr key={level.label} className="border-b border-border align-top">
                  <td className="py-3 pr-3 sm:pr-4 font-mono whitespace-nowrap">{level.range}</td>
                  <td className="py-3 pr-3 sm:pr-4 font-medium">{level.label}</td>
                  <td className="py-3 text-muted-foreground">{level.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <LazyAdSlot placement="inContent" />
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">How WPM is measured</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            SparowTyping counts the characters of correctly typed words, spaces included, and divides by five to get words. That number divided by the minutes is your WPM. The clock starts with your first key. Accuracy is shown next to speed, because fast typing with many errors is not fast in practice.
          </p>
        </section>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">How to get faster</h2>
          <ol className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground list-decimal pl-5">
            <li>Get accurate first. Speed built on errors does not last.</li>
            <li>Train the letter pairs that are slow for you. <Link className="underline" to="/learn">Adaptive practice</Link> finds them for you.</li>
            <li>Set a number to beat. Research on typists found that a clear personal goal matters more than hours alone.</li>
            <li>Keep sessions short and daily. A <Link className="underline" to="/games">game</Link> a day keeps a streak going.</li>
          </ol>
        </section>
        <PageGuide heading="Questions about typing speed" />
        <p className="text-xs text-muted-foreground">
          Sources: Dhakal, Feit, Kristensson and Oulasvirta, "Observations on Typing from 136 Million Keystrokes", CHI 2018; Keith and Ericsson, "A deliberate practice account of typing proficiency", 2007.
        </p>
      </main>
      <Footer />
    </div>
  );
}
