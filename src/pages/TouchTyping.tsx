import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";
import { Ideas } from "@/ideas/Ideas";
export default function TouchTyping() {
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-4xl space-y-8">
        <div>
          <p className="eyebrow">Touch typing basics</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-semibold">
            Learn touch typing, one calm step at a time.
          </h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
            Touch typing means finding keys by learned movement while keeping
            your attention on the text. Start with accuracy and a comfortable
            setup; speed is a result to observe, not a reason to rush.
          </p>
        </div>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">1. Settle into your keyboard</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Sit comfortably, leave room to move your hands, and keep your
            shoulders relaxed. On most keyboards F and J have a small bump for your index fingers. The home row is A S D F
            and J K L ;, with thumbs near Space. Another layout, or your own needs, can call for other places.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The site cannot see your hands. Your computer decides which letter a key writes. If the letters on the screen do not fit your keys, look at them in Keyboard Lab.
          </p>
          <Link className="forge-button-secondary mt-5" to="/keyboard-lab">
            Check your keyboard
          </Link>
        </section>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">
            2. Work with a small set of letters
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            New to the keyboard? Follow the structured English/QWERTY course from
            home-row keys through punctuation, then train sustained speed. Each lesson says what to reach, and is done when you pass two texts.
          </p>
          <Link className="forge-button mt-5" to="/lessons">Explore typing lessons</Link>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Use adaptive practice to build familiarity before adding complexity.
            Read the next part of the word, type at a manageable pace, and
            reduce speed when errors repeat. A key counts as learned only after many right presses, not after one fast lesson.
          </p>
          <Link className="forge-button mt-5" to="/typing-practice">
            Start adaptive practice
          </Link>
        </section>
        <LazyAdSlot placement="inContent" />
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">
            3. Choose how to handle mistakes
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Normal practice lets mistakes remain visible so you can see what you
            typed and correct them. With “Stop on error” the test waits for the right key. In both, a mistake still counts in the accuracy after you correct it.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Input accuracy counts every key you pressed. Final text accuracy
            describes what remains. A corrected passage can therefore have
            perfect final text and lower input accuracy.
          </p>
          <Link
            className="text-primary underline underline-offset-4 min-h-11 inline-flex items-center mt-3"
            to="/about"
          >
            Understand the measurements
          </Link>
        </section>
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">4. Make a short practice loop</h2>
          <ol className="mt-4 list-decimal pl-5 space-y-3 text-sm leading-relaxed text-muted-foreground">
            <li>Take a first test at an easy pace, on a new text.</li>
            <li>Choose one repeated error or weak pair of letters to practise.</li>
            <li>Complete a focused lesson, with breaks when needed.</li>
            <li>
              Test again with the same rules, and on a new text.
            </li>
          </ol>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            A few focused minutes can be easier to sustain than a rushed long
            session. There is no promised speed or fixed improvement timetable.
            Compare only tests of the same kind.
          </p>
        </section>
        <Ideas />
        <div className="flex flex-wrap gap-4">
          <Link className="forge-button" to="/typing-test">
            Take a first test
          </Link>
          <Link className="forge-button-secondary" to="/learn">
            Build a practice habit
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
