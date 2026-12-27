import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { articles, loaders } from "virtual:blog";
import type { Block } from "../../build/blog/markdown.mjs";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ArticleBody } from "@/components/blog/ArticleBody";
import { ArticleFacts } from "@/components/blog/ArticleFacts";
import NotFound from "./NotFound";

const WORDS = {
  en: {
    all: "All articles",
    loading: "Loading the article…",
    failed: "This article could not be loaded. Check your connection and try again.",
    retry: "Try again",
    made: "How this article was made",
    how: "Written with the help of AI. Figures measured by SparowTyping come from its own typing engine. A person read and approved the article before it was published. Exam rules change, so the notice for your own exam always decides.",
    wrong: "Found a mistake?",
    tell: "Tell us",
    more: "Read next",
  },
  hi: {
    all: "सभी लेख",
    loading: "लेख खुल रहा है…",
    failed: "यह लेख नहीं खुल सका। इंटरनेट देखकर फिर कोशिश करें।",
    retry: "फिर कोशिश करें",
    made: "यह लेख कैसे बना",
    how: "यह लेख एआई की मदद से लिखा गया है। SparowTyping के मापे हुए आँकड़े उसके अपने टाइपिंग इंजन से आए हैं। छपने से पहले एक व्यक्ति ने इसे पढ़कर मंज़ूरी दी। परीक्षा के नियम बदलते रहते हैं, इसलिए अपनी परीक्षा की अधिसूचना को ही अंतिम मानें।",
    wrong: "कोई गलती दिखी?",
    tell: "हमें बताएँ",
    more: "आगे पढ़ें",
  },
};

function Article({ slug }: { slug: string }) {
  const article = articles.find((item) => item.slug === slug);
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loaders[slug]().then(
      (module) => { if (live) setBlocks(module.default); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [slug]);
  const words = WORDS[article.lang];
  const others = articles.filter((item) => item.slug !== slug).sort((a, b) => Number(b.lang === article.lang) - Number(a.lang === article.lang)).slice(0, 3);
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-3xl" lang={article.lang}>
        <article>
          <Link to="/blog" className="inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">{words.all}</Link>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">{article.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{article.description}</p>
          <ArticleFacts article={article} className="mt-4 mb-8" />
          {blocks ? <ArticleBody blocks={blocks} /> : failed ? (
            <div role="alert" className="panel p-5">
              <p>{words.failed}</p>
              {/* A failed module stays failed in this page, so the retry loads the page again. */}
              <button type="button" className="forge-button mt-4" onClick={() => window.location.reload()}>{words.retry}</button>
            </div>
          ) : <p role="status" className="min-h-[60vh] text-muted-foreground">{words.loading}</p>}
        </article>
        <aside className="panel mt-10 p-5 text-sm leading-relaxed text-muted-foreground">
          <h2 className="text-base font-medium text-foreground">{words.made}</h2>
          <p className="mt-2">{words.how}</p>
          <p className="mt-2">{words.wrong} <Link className="text-primary underline underline-offset-4" to="/feedback">{words.tell}</Link></p>
        </aside>
        {others.length > 0 && (
          <nav aria-label={words.more} className="mt-8">
            <h2 className="text-lg font-medium">{words.more}</h2>
            <ul className="mt-2">
              {others.map((item) => (
                <li key={item.slug} lang={item.lang}>
                  <Link to={item.path} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{item.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </main>
      <Footer />
    </div>
  );
}

export default function BlogPost() {
  const { slug = "" } = useParams();
  return Object.hasOwn(loaders, slug) ? <Article key={slug} slug={slug} /> : <NotFound />;
}
