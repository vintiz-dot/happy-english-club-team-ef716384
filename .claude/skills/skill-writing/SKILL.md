---
name: skill-writing
description: Use whenever you create, update, review or delete a skill (a SKILL.md and its files) in the HEC app repo or the hanoienglish.com site repo (vintiz-dot/hec-site). Covers where facts live, how much to prescribe, skills for outside systems, and keeping skills current. Not for the ten third-party skills copied under MIT, which stay unchanged.
---

# Writing HEC skills

Written 1 Jan 2027 (HEC owner's request, from a video on writing better Claude skills and Anthropic's prompting guide). Review it, and every skill written under it, by **1 Jul 2027**.

## Goal

A skill is a note to a capable colleague who has never seen this project: what the job is for, what they need to know that they can't look up, and how to tell when it's done. A good HEC skill is short, points to where facts already live, and still reads true in six months. The test: hand the skill to a new session with no other context. If it would be confused, or would follow a rule without knowing why, the skill isn't finished.

## What "done" looks like for a skill

- `SKILL.md` starts with YAML front matter: `name` (the folder name) and a `description` that says **when** to use the skill (the trigger: the words or situations), not only what it is. Sessions decide whether to load a skill from the description alone.
- Under a dated line: written on, by whose request, and a review-by date (about six months out).
- A **Goal** section and a **Done when** section. Steps only where order genuinely matters.
- Every fact either lives here (and nowhere else) or is a link to the file that owns it.
- Each hard rule has its reason next to it.
- Placed in `.claude/skills/<name>/` of the repo it serves. In the app repo `.claude/` is gitignored, so add it with `git add -f`. Listed in that repo's `AGENTS.md` (app: "Shared skills" section) with one line on when to use it.
- Checked by reading it cold: would a new session do the right thing with only this file and the links?

## Principles

### 1. One home for each fact

Before writing a fact into a skill, look for where it already lives: `AGENTS.md`, `docs/agents/*.md`, `.agents/product-marketing.md` (HEC's marketing facts, proof and voice), `kb/` in hec-site (the public knowledge base), another skill, or the code itself. If it exists, link to it. If it doesn't, put it in the one place most sessions will read, then link there from the skill.

Why: a fact copied into two files drifts. HEC has been bitten by this: the site once said the teacher's licence was from New Jersey in one place and Washington, D.C. in another; Mars is "12 at most" on the site and 14 in the app. A skill that restates prices, class sizes, schedules or qualifications will be wrong the next time they change. Link; don't copy. Prices, dates and qualifications in particular belong in the owning fact file, never in a skill.

### 2. Respect the model: goal, context, done

State the goal, give the context a newcomer lacks, and define what "done" looks like. Let the session choose the steps. Prescribe steps only where the order is forced (a build before a check, a migration before a deploy) or where there is evidence the model gets it wrong without them.

- Explain why. Anthropic's guide: "Providing context or motivation behind your instructions... can give Claude more information about your goals", and Claude "can generalize from the explanation". A rule with its reason also tells a future editor when the rule can go.
- Say what to do, not only what not to do ("Tell Claude what to do instead of what not to do").
- Use ordinary wording. Where an old prompt said "CRITICAL: You MUST use this tool when...", the guide suggests "Use this tool when..."; current models follow normal instructions and over-apply shouted ones.
- No "think carefully", "be thorough" or "double-check everything" lines. They add no information, and on current models blanket self-checking can cause over-verification. If a specific check matters, name it and its criterion ("run `node tools/check-render.mjs`; it must pass").
- Ask for the outcome you want, in the imperative. "Can you suggest changes" gets suggestions; "Change X" gets changes.
- Examples help when the format is the point (3 to 5 varied ones, marked as examples). Don't add examples that the model will copy word for word where you wanted judgement.

### 3. Rigid rules need evidence and a reason

Add a hard rule only when something went wrong without it, or the cost of a mistake is high (money, children's data, production, anything public). Write the rule, then the reason and, if you know it, the incident: "Never apply a migration yourself: the deploy applies them in order after merge (owner, 8 Dec 2026)."

When a rule only guards against an old model's habit, mark it so it can be tested and removed later.

### 4. Complex outside systems get their own skill

Supabase, the Zalo bot, Cloudflare (Pages, Workers, R2), Lark, GitHub Pages and similar each deserve one skill (or one `docs/agents/` topic file) describing their structure: what lives where, names of projects and resources (never secret values), how to look before acting, and how changes ship. Other skills link to it instead of re-explaining.

For any outside system, look around before acting: list what exists, read the current state, then change the smallest thing. If you meet a complex system with no skill, map it into a new one as part of the work, and say so in your report.

### 5. Keep skills current

- Date every skill and give it a review-by date.
- When a skill is older than its review date, reread it against the code and the fact files, fix what drifted, and set a new date.
- Periodically try the task with a guard rail removed. If the result is still right, delete the rule: every unneeded rule costs attention and makes the needed ones easier to miss.
- When you find a skill that contradicts `AGENTS.md` or a fact file, the fact file wins; fix the skill.

### 6. HEC's own limits still apply

A skill never widens what a session may do. It cannot pre-approve sending messages, paying, publishing or touching production; the owner's instructions in `AGENTS.md` and the session's own rules decide those. Don't write "no need to ask" into a skill.

Children's privacy goes in every skill that touches students: first names or nicknames only in anything public, no photos, schools or class lists without the family's agreement.

### 7. Write for both languages where the output is bilingual

Most HEC parents read Vietnamese. A skill that produces parent-facing text should say that every output has a Vietnamese twin written naturally (not word for word), and that a Vietnamese reader checks it.

## Where I (the author of this skill) would push back on the source advice

- "Replace rigid steps with goals" has limits here. Deploy, migration and money rules in `AGENTS.md` are deliberately rigid because the cost of a wrong guess is high and they record real incidents. Keep those; just keep their reasons attached.
- "Remove guard rails to test them" should never be tried on rules about money, children's data, secrets or production. Test removal only where a wrong result is cheap and visible (formatting, tone, which file to read first).
- The video suggests one meta skill holds *all* guidance for writing skills. Keep this file about skill-writing only; project facts stay in their own homes (principle 1).

## Done when

The skill you wrote or changed meets every bullet under "What 'done' looks like", links instead of copying, gives each rule a reason, has a review-by date, is listed in the repo's `AGENTS.md`, and a cold read of it tells a new session what the job is and how to know it's finished.

## Sources

- Anthropic, "Prompting best practices", Claude Platform Docs: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices (sections "Be clear and direct", "Add context to improve performance", "Control the format of responses", "Tool usage", "Overthinking and excessive thoroughness", "Prompt for better reasoning").
- TJ Digital, "How to get Claude to write better skills" (short video, transcript in the HEC project files, 1 Jan 2027).
