import { Link, useLocation } from "react-router-dom";
import { SEO_ROUTE_DATA } from "@/lib/seo";

const TEST_LINKS = [
  { to: "/1-minute-typing-test", label: "1 minute typing test" },
  { to: "/3-minute-typing-test", label: "3 minute typing test" },
  { to: "/learn", label: "Adaptive typing practice" },
  { to: "/lessons", label: "Free typing lessons" },
  { to: "/games", label: "Typing games" },
  { to: "/hindi-typing-test", label: "Hindi typing test" },
  { to: "/average-typing-speed", label: "What is a good WPM?" },
];

/**
 * The questions a public page answers in its search data, shown on the page
 * itself. Google requires FAQ markup to match text that visitors can read.
 */
export function PageGuide({ heading, links = false }: { heading: string; links?: boolean }) {
  const { pathname } = useLocation();
  const data = SEO_ROUTE_DATA[pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/"];
  if (!data?.faq?.length) return null;
  return (
    <section className="panel p-5 sm:p-7" aria-labelledby="page-guide-title">
      <h2 id="page-guide-title" className="text-xl font-medium">{heading}</h2>
      {links && data.intro ? <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">{data.intro}</p> : null}
      <dl className="mt-5 grid gap-6 md:grid-cols-3">
        {data.faq.map((item) => (
          <div key={item.q}>
            <dt className="text-sm font-medium">{item.q}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</dd>
          </div>
        ))}
      </dl>
      {links ? (
        <nav aria-label="More typing practice" className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {TEST_LINKS.filter((link) => link.to !== pathname).map((link) => (
            <Link key={link.to} to={link.to} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground">
              {link.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </section>
  );
}
