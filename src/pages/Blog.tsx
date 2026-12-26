import { Link } from "react-router-dom";
import { articles } from "virtual:blog";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SEO_ROUTE_DATA } from "@/lib/seo";
import { ArticleFacts } from "@/components/blog/ArticleFacts";

export default function Blog() {
  const page = SEO_ROUTE_DATA["/blog"];
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-4xl space-y-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold">{page?.h1}</h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-relaxed">{page?.description}</p>
        </div>
        <ul className="space-y-5">
          {articles.map((article) => (
            <li key={article.slug} className="panel relative p-5 sm:p-7" lang={article.lang}>
              <h2 className="text-xl font-medium leading-snug">
                {/* The link covers the whole card. */}
                <Link to={article.path} className="after:absolute after:inset-0 hover:underline underline-offset-4">{article.title}</Link>
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{article.description}</p>
              <ArticleFacts article={article} className="mt-4" />
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
