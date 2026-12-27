---
title: InScript vs Remington GAIL vs Kruti Dev: which needs fewer keys?
description: We typed the same 69,480 Hindi words on InScript, Remington GAIL and Kruti Dev 010 in software and counted every key press. The gap is about 5%.
lang: en
keyword: inscript vs remington gail
topic: layout-effort
created: 2026-12-26
writer: claude, in the project thread
published: 2026-12-27
updated: 2026-12-27
approvedBy: Dev
approvedAt: 2026-12-27
approvedHash: b1961153b2479ee7b7d96759c1f87ea6
---

If you are choosing a Hindi keyboard layout for an exam, you will hear that one of them is "much faster". We wanted a number instead of an opinion, so we counted the keys.

The short answer on InScript vs Remington GAIL: InScript needs about 5% fewer key presses for the same text. That is too little to decide by. The layout your exam allows, and the one your fingers already know, matter far more.

## What we counted

SparowTyping has 300 original Hindi practice passages with 69,480 words in total. Our typing engine knows which keys produce every letter on each layout, so it can work out the full key sequence for a passage without a person typing it. We ran all 300 passages through three layouts and always took the shortest way, including the keys that type a whole joined letter.

```bars Key presses per Hindi word, space included
InScript | 5.11 | 5.11
Kruti Dev 010 | 5.38 | 5.38
Remington GAIL | 5.39 | 5.39
```

Here one press means one character key, even when Shift is held down with it. Our own tests count key depressions in the same way.

| Layout | Keys for all passages | Presses with Shift | Keys per word if Shift and Alt digits count too |
|---|---|---|---|
| InScript | 354,893 | 11.4% | 5.69 |
| Remington GAIL | 374,615 | 9.2% | 5.91 |
| Kruti Dev 010 | 373,730 | 9.1% | 6.03 |

## What 5% means in a real test

Take a ten minute test at 25 words per minute. That is 250 words. InScript needs about 1,277 presses for them and Remington GAIL about 1,348. The difference is 71 presses.

If you press keys at the same speed on both, 71 presses are worth about 32 seconds in ten minutes. A learner who often stops to look for a key can lose more than that. So the layout you can use without looking down is the faster one for you, whatever the table says.

## Where each layout costs you something

**InScript** can build every joined letter with one extra key, `D`, which types the halant. It also has keys for frequent joins: `Shift+3` adds ्र, `Shift+4` types the reph र्, `Shift+5` is ज्ञ, `Shift+6` is त्र, `Shift+7` is क्ष and `Shift+8` is श्र. With them प्र takes two presses instead of three. If you never use these six keys, you need 5.23 presses per word, and the lead over Remington GAIL shrinks to about 3%.

**Remington GAIL** has short ways to type many joins. The price is that the order on the keyboard is not the order in which you speak. The sign ि is typed before its letter, and the reph in कर्म is typed after the म.

**Kruti Dev 010** uses nearly the same keys as Remington GAIL, but some characters have no key at all. They need an Alt code: hold Alt and type four digits on the number pad. In our passages that happened about 39 times in every 1,000 words. The most common case is the chandrabindu ँ, which is `Alt+0161`. This is why Kruti Dev needs the most work when every single press is counted.

The same five words show the difference:

| Word | InScript | Remington GAIL | Kruti Dev 010 |
|---|---|---|---|
| प्रकार | `H` `Shift+3` `K` `E` `J` | `I` `Z` `D` `K` `J` | `I` `Z` `D` `K` `J` |
| किताब | `K` `F` `L` `E` `Y` | `F` `D` `R` `K` `C` | `F` `D` `R` `K` `C` |
| कर्म | `K` `Shift+4` `C` | `D` `E` `Shift+Z` | `D` `E` `Shift+Z` |
| पत्र | `H` `Shift+6` | `I` `Shift+9` | `I` `=` |
| पाँच | `H` `E` `Shift+X` `;` | `I` `K` `Shift+W` `A` `P` | `I` `K` `Alt+0161` `P` |

## How to choose

1. **Read your notice first.** If it names one layout, the question is settled. Sometimes you may choose: an [SSC notice of 26 October 2021](https://doc.ssc.nic.in/SecAudit/SSCFileServer/PortalManagement/UploadedFiles/CHSL_2019_Skill_Test_Important_Notice_26102021.pdf) offered InScript, Kruti Dev, Remington GAIL and Remington CBI for the Hindi typing test. Look for the words InScript, Remington GAIL, Kruti Dev and Mangal. Mangal is a font for Unicode text, not a layout, so check which layout goes with it.
2. **Already type on one of them?** Stay with it if your exam allows it. Moving to a new layout for 5% is a poor trade shortly before a test.
3. **Starting from zero with a free choice?** InScript has one rule that works for all joined letters, produces Unicode text and is one of the [keyboard layouts of Windows](https://learn.microsoft.com/en-us/globalization/windows-keyboard-layouts). Remington GAIL is a sensible choice if your office or training centre uses it.

You can try the same kind of passage on each layout before you decide: [InScript test](/inscript-hindi-typing-test), [Remington GAIL test](/remington-gail-typing-test) and [Kruti Dev test](/krutidev-typing-test). If you are not sure which key is where, open the [printable keyboard charts](/hindi-keyboard-chart) beside the test.

## A 20 minute trial

- Print or open the chart for two layouts.
- Spend ten minutes on each with an easy passage. Do not watch the speed.
- Note how often you had to look at the chart in the last two minutes.
- Do this again the next day. The layout with fewer looks on day two is the one to continue with.

## What this count does not show

A key count is not a speed test. It does not measure how far your fingers move, how often the same finger works twice in a row, or how long a layout takes to learn. It also depends on the text: a passage with many joined letters or many ँ signs changes the figures. We have not measured people learning the three layouts side by side, so we make no claim about which is easier.

## Sources and method

The figures come from the 300 passages and the layout tables that SparowTyping itself uses, counted on 26 December 2026. Every character in the passages could be typed on all three layouts. The InScript table is that of the Windows keyboard. The example speed of 25 words per minute for Hindi over ten minutes is taken from the [railway typing skill test instructions of 6 February 2026](https://rrbahmedabad.gov.in/wp-content/uploads/2024/09/Special-Instructions-to-CBTST-CEN-06-2024-6.2.2026.pdf). Your own notice may ask for something else, and it always decides.
