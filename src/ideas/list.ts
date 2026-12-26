export interface Idea {
  id: string;
  href: string;
  title: string;
  line: string;
  alt: string;
}

export const heading = "Before the next test";

export const ideas: Idea[] = [
  {
    id: "typing-1",
    href: "/lessons",
    title: "Find F and J first",
    line: "Two small bumps tell your hands where home is.",
    alt: "Two large keys, F and J, each with a raised bump. The other fingers rest on A S D and K L semicolon.",
  },
  {
    id: "typing-2",
    href: "/average-typing-speed",
    title: "What counts as a word",
    line: "Every five characters, spaces included.",
    alt: "mango juice is sweet, laid out in four rows of five characters. It is four words here and four in WPM.",
  },
  {
    id: "typing-3",
    href: "/hindi-typing-test",
    title: "30 WPM in Hindi",
    line: "About 9,000 keys an hour, two and a half each second.",
    alt: "9,000 keys an hour is two and a half keys a second. SSC CHSL treats this as 30 words a minute in Hindi.",
  },
];
