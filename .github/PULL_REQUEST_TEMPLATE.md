## Summary

- What changed and why:
- Issue, if there is one:

## Checks

- [ ] `npm run check` passes (paste the test counts)
- [ ] A new test fails without this change, or I explained why there is none
- [ ] Scoring, replay and saved results are unchanged, or an issue agreed on the change and PHP matches
- [ ] No new personal data is stored or sent, and no text, font or image was added without a license that allows it

Screenshots, for anything visible:

---

*Delete the rest if nothing visible changed.*

## Arcade & UI Anti-"AI Look" Checklist (§6.2)

Every screen touched by this PR must satisfy both lists below. Document a one-line engineering rationale for any deliberate exception.

### Forbidden Patterns (must be absent)
- [ ] No purple-to-blue or pink-to-orange gradients
- [ ] No glassmorphism or `backdrop-filter: blur(...)` HUD panels
- [ ] No gradient text (`background-clip: text` decorative fills)
- [ ] No indiscriminate glow on every element (additive energy strictly on shots, explosions, thrusters, or single active expected key)
- [ ] No generic `rounded-2xl` cards with soft drop shadows inside the game HUD
- [ ] No emoji used as UI icons
- [ ] No decorative icon confetti (sparkles, rockets, lightning) beside headings
- [ ] No centered-everything page or HUD layouts
- [ ] No identical card grids for game selection with stock descriptions
- [ ] No generic motivational filler copy ("Unleash your potential", "Level up your skills", "Elevate your typing")
- [ ] No random floating background blobs
- [ ] No unmodified default Tailwind palette tokens in game surfaces
- [ ] No shadows that disagree on light direction
- [ ] No more than two typefaces active on any single screen

### Required Craft & Accessibility Standards
- [ ] Strict `4 px` spacing grid with aligned typographic baselines
- [ ] Clear visual hierarchy (one dominant element per screen) and purposeful asymmetry
- [ ] Original vector geometry drawn specifically for each mode
- [ ] Event-tied motion only (nothing animates without a gameplay or state cause)
- [ ] `prefers-reduced-motion` & in-game reduced-motion respected (`0` shake, `0` hit-stop, `0` particles)
- [ ] Word label plates maintain `>= 7:1` WCAG contrast; color is paired with shape/stroke/position cues
- [ ] Photosensitivity flash limiter active (`<= 2` guarded flashes per `1,000 ms` rolling window; red area `<= 10%`)
