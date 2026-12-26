import type { Block } from "./markdown.mjs";
export interface ArticleMeta {
  title: string;
  description: string;
  lang: "en" | "hi";
  keyword?: string;
  topic?: string;
  created?: string;
  writer?: string;
  published?: string;
  updated?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvedIn?: string;
  approvedHash?: string;
}
export interface Article {
  slug: string;
  path: string;
  meta: ArticleMeta;
  body: string;
  blocks: Block[];
  words: number;
  minutes: number;
  draft?: boolean;
}
export interface ArticleSummary {
  slug: string;
  path: string;
  title: string;
  description: string;
  lang: "en" | "hi";
  published: string | null;
  updated: string | null;
  reviewer: string | null;
  minutes: number;
  draft: boolean;
}
export const BLOG_DIRECTORY: string;
export const BLOG_INDEX: { title: string; h1: string; description: string };
export function parseArticle(slug: string, source: string): Article;
export function formatArticle(article: Pick<Article, "meta" | "body">): string;
export function contentHash(article: Pick<Article, "slug" | "meta" | "body">): string;
export function approvalProblem(article: Article): string | null;
export function loadDrafts(directory?: string): Article[];
export function loadPosts(directory?: string, options?: { verify?: boolean }): Article[];
export function loadBlog(options?: { preview?: boolean; directory?: string }): Article[];
export function blogPreview(environment?: Record<string, string | undefined>): boolean;
export function summary(article: Article): ArticleSummary;
export function blogRoutes(articles: Article[]): Record<string, Record<string, unknown>>;
