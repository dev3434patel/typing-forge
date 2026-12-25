import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LateSendForm } from "@/message/LateSendForm";
export default function Contact() {
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-semibold">Contact</h1>
        <p className="mt-4 text-muted-foreground leading-relaxed">
          Write to us here and we will answer by email. For a fault or a suggestion,{" "}
          <Link className="text-primary underline underline-offset-4" to="/feedback">Problems and ideas</Link> also takes
          pictures. Never send your password.
        </p>
        <LateSendForm kind="contact" />
      </main>
      <Footer />
    </div>
  );
}
