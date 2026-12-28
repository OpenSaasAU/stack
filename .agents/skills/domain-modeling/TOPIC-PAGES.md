# Topic Pages

A topic page in `docs/topics/` is the one place for the decisions of one area, such as `docs/topics/admin-screens.md`. An agent reads it before it changes that area.

## Where a decision goes

1. **The area has a topic page**: add one line to it, or change the line that is now wrong.
2. **The area has only ADRs**: change the ADR that covers it. Don't start a page beside ADRs on the same area, because two places drift apart. Offer to combine them instead.
3. **Nothing covers the area**: start a page named after the area, not the decision.

## What a line holds

- What to do and the reason, in one or two sentences, in the terms of `CONTEXT.md`.
- Only what an agent could wrongly undo and cause a real bug. Leave out what the code or its test names already say, issue history and dropped options.
- What is true now. When the decision changes, rewrite the line. Git keeps the old one.

Keep a page under about 500 words. When it outgrows that, cut lines before you split it. Put a question the maintainer hasn't settled under "Not decided".

## Its rules

A line that is a rule for code also gets a row in `docs/adr/rule-coverage.md`, with the page's path as its link text: `[docs/topics/<area>.md](../topics/<area>.md)`. End the Rule cell with a short "Why:". A rule no check can catch gets a row too, as `uncovered`. `recall` serves every row, so an agent sees the rule and the page together. Put the row after the page's other rows, then run `pnpm rules:write`.

## Combining ADRs into a page

Check every line against the code, and break each rule to see its check fail. Then delete the ADR files, move their rows to the page's path, list the ADRs under "Replaces" with a link to their last full text, and update every reference to them.
