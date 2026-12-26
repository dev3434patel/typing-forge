import type { ArticleSummary } from "../../../build/blog/store.mjs";

const day = (value: string, lang: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Date and reading time in the article's own language; a clear mark on unapproved drafts. */
export function ArticleFacts({ article, className = "" }: { article: ArticleSummary; className?: string }) {
  const hindi = article.lang === "hi";
  return (
    <p className={`flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground ${className}`}>
      {article.draft && <strong className="text-destructive">Draft, not published</strong>}
      {article.published && <time dateTime={article.published}>{day(article.published, article.lang)}</time>}
      {article.updated && article.updated !== article.published && (
        <span>{hindi ? "बदला गया" : "Updated"} <time dateTime={article.updated}>{day(article.updated, article.lang)}</time></span>
      )}
      <span>{hindi ? `पढ़ने का समय ${article.minutes} मिनट` : `${article.minutes} min read`}</span>
    </p>
  );
}
