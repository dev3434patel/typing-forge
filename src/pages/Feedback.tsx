import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { heads } from "@/message/head";
import { LateSendForm } from "@/message/LateSendForm";
export default function Feedback() {
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-semibold">{heads.en.title}</h1>
        <p className="mt-4 text-muted-foreground leading-relaxed">
          {heads.en.lead}
        </p>
        <LateSendForm kind="ideas" />
      </main>
      <Footer />
    </div>
  );
}
