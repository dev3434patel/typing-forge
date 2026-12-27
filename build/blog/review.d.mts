import type { Block } from "./markdown.mjs";
import type { Article } from "./store.mjs";
export interface Finding { level: "stop" | "look"; message: string }
export interface SiteContext {
  routes: string[];
  pages?: { path: string; title: string; text: string }[];
  articles?: Article[];
  taken?: { title: string; url: string }[];
  checkKeys?: (blocks: Block[]) => { checked: number; problems: string[] };
}
export const LIMITS: Record<string, number>;
export function overlap(text: string, other: string): number;
export function claims(text: string): string[];
export function reviewArticle(article: Article, site: SiteContext): { findings: Finding[]; blocked: boolean; claims: string[]; sources: string[]; keysChecked: number; words: number };
