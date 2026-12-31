import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { PageGuide } from "@/components/layout/PageGuide";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";

const STEPS = [
  { title: "Make a class", text: "Give the batch a name and paste the names of your learners, one on each line." },
  { title: "Set the work", text: "Choose Hindi or English, the time and a goal. For Hindi you can take an exam pattern such as CPCT or SSC CHSL, and the keyboard your learners use. You can also paste your own passage." },
  { title: "Let them type", text: "On a shared computer each learner picks a name, types and hands over to the next one. For learners with a computer of their own, send the link of the work. They send you back a short code." },
  { title: "Print the results", text: "Speed, accuracy and mistakes of the whole batch are in one list, with the name of your centre on top. You can print it or save it for Excel." },
];

export default function CoachingClass() {
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-4xl space-y-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold">Typing class for coaching centres</h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">
            Give your batch a Hindi or English typing test, let learners take turns on the same computer, and print one result sheet. It is free, and nobody needs an account.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link className="forge-button" to="/classroom">Open the typing class</Link>
            <Link className="forge-button-secondary" to="/hindi-typing-test">Try the Hindi typing test</Link>
          </div>
        </div>
        <section className="panel p-5 sm:p-7" aria-labelledby="steps-title">
          <h2 id="steps-title" className="text-xl font-medium">How a class works</h2>
          <ol className="mt-5 space-y-5">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span aria-hidden="true" className="w-5 shrink-0 font-mono text-primary">{index + 1}</span>
                <div>
                  <h3 className="font-medium">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <LazyAdSlot placement="inContent" />
        <section className="panel p-5 sm:p-7">
          <h2 className="text-xl font-medium">What to know before you start</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>The class lives in one browser on one computer. Save the class file now and then, as a copy or to open the class on another computer.</li>
            <li>Anybody who uses that browser can open the class. On a computer for everyone, write first names or roll numbers.</li>
            <li>A code from another computer shows the numbers of a test. It cannot show who sat at the keyboard, so hold important tests in your centre.</li>
            <li>The results are for practice. They are not an official typing certificate.</li>
          </ul>
        </section>
        <PageGuide heading="Questions from teachers" links />
      </main>
      <Footer />
    </div>
  );
}
