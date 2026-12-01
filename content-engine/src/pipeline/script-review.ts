/**
 * The script review: a second reader checks the story itself (point, telling, ending) before a person checks the
 * facts and before anything is voiced, painted or rendered. What it finds costs a text edit here, not a render.
 * Bound to the exact script: any change to script.json asks for a fresh review.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { bodySection } from "../core/markdown.ts";
import { ContextBundle } from "../core/context.ts";
import type { Task } from "../core/tasks.ts";
import { canonicalJson, readJson, sha256, writeJson } from "../core/util.ts";
import type { Workspace } from "../core/workspace.ts";
import { voiceTokens, type Script } from "../skills/write-script/schema.ts";
import type { EpisodeRef } from "./episode.ts";
import { researchPath } from "./research.ts";
import { signOffOf, wordBudget, type SeriesData } from "./script-check.ts";

export interface ScriptReview {
  script_hash: string;
  /** The story as a stranger would retell it from the voiceover alone. */
  retell?: { who: string; what_was_done: string; why: string; what_happened: string; what_it_means: string };
  verdict: "pass" | "fail";
  issues: { beat: string; problem: string; fix: string }[];
}

export function scriptReviewPath(ep: EpisodeRef): string {
  return join(ep.dir, "script-review.json");
}

/** Every failed review of this episode's earlier scripts, oldest first: the next reviewer reads them so it doesn't undo a fix one of them asked for. */
export function scriptReviewHistoryPath(ep: EpisodeRef): string {
  return join(ep.dir, "script-review-history.json");
}

export function readReviewHistory(ep: EpisodeRef): ScriptReview[] {
  const path = scriptReviewHistoryPath(ep);
  return existsSync(path) ? readJson<ScriptReview[]>(path) : [];
}

/** Keeps a failed review once, before the script is fixed and the review file is written over. */
export function recordFailedReview(ep: EpisodeRef, review: ScriptReview): void {
  const history = readReviewHistory(ep);
  if (history.some((r) => r.script_hash === review.script_hash)) return;
  writeJson(scriptReviewHistoryPath(ep), [...history, review]);
}

/** All of script.json as written: a review holds only for the script it read. */
export function scriptReviewHash(script: unknown): string {
  return sha256(canonicalJson(script));
}

function writtenScriptHash(ep: EpisodeRef): string {
  return scriptReviewHash(readJson(join(ep.dir, "script.json")));
}

/** The review on file, if it is for the script now in script.json. */
export function currentScriptReview(ep: EpisodeRef): ScriptReview | null {
  const path = scriptReviewPath(ep);
  if (!existsSync(path)) return null;
  const review = readJson<ScriptReview>(path);
  return review.script_hash === writtenScriptHash(ep) ? review : null;
}

function reviewErrors(value: unknown, hash: string): string[] {
  const r = value as Partial<ScriptReview> | null;
  if (!r || typeof r !== "object") return ["the review must be a JSON object"];
  const errors: string[] = [];
  if (r.script_hash !== hash) errors.push(`"script_hash" must be "${hash}" (the script this review read)`);
  if (r.verdict !== "pass" && r.verdict !== "fail") errors.push('"verdict" must be "pass" or "fail"');
  const retell = r.retell as Record<string, unknown> | undefined;
  for (const k of ["who", "what_was_done", "why", "what_happened", "what_it_means"]) {
    if (!retell || typeof retell[k] !== "string" || !(retell[k] as string).trim()) errors.push(`"retell.${k}" is required: retell the story from the voiceover first`);
  }
  if (!Array.isArray(r.issues)) errors.push('"issues" must be a list');
  else {
    r.issues.forEach((i, k) => {
      if (!i || typeof i.beat !== "string" || typeof i.problem !== "string" || typeof i.fix !== "string") errors.push(`issues[${k}] needs "beat", "problem" and "fix" (strings)`);
    });
    if (r.verdict === "fail" && r.issues.length === 0) errors.push('a "fail" lists at least one issue');
    if (r.verdict === "pass" && r.issues.length > 0) errors.push('a "pass" has no issues: anything listed must be fixed, so the verdict is "fail"');
  }
  return errors;
}

/** The review task: the house rules, this channel's files and the script, nothing else. */
export function scriptReviewTask(ws: Workspace, ep: EpisodeRef, series: SeriesData): Task {
  const ch = ep.channel;
  const scriptPath = join(ep.dir, "script.json");
  const reviewPath = scriptReviewPath(ep);
  const hash = writtenScriptHash(ep);
  const ctx = new ContextBundle(ws, { purpose: "script review", channel: ch.slug, series: ep.series, skills: [series.skills.script] });
  ctx.addFile(ws.rel(ch.doc.abs), "channel");
  ctx.addFile(ws.rel(ch.series.get(ep.series)!.abs), "channel");
  for (const name of series.characters) ctx.addFile(ch.characters.get(name)!.rel, "channel");
  ctx.addFile(`skills/${series.skills.script}/SKILL.md`, "skill");
  ctx.addFile(ws.rel(scriptPath), "channel");
  const dossier = existsSync(researchPath(ep.dir));
  if (dossier) ctx.addFile(ws.rel(researchPath(ep.dir)), "channel");
  const history = readReviewHistory(ep);
  if (history.length)
    ctx.addInline(
      "earlier reviews of this episode",
      [
        "Each failed an earlier version of this script; the script now in script.json was rewritten to fix them. Oldest first.",
        ...history.map((r, k) => [``, `Review ${k + 1}:`, ...r.issues.map((i) => `- ${i.beat}: ${i.problem} → ${i.fix}`)].join("\n")),
      ].join("\n"),
    );
  const { lo, hi } = wordBudget(ws, ch, series);
  const words = readJson<Script>(scriptPath).beats.reduce((n, b) => n + voiceTokens(b.voiceover).length, 0);

  const instructions = `
Review the script \`${ws.rel(scriptPath)}\` before anyone checks its facts or anything is voiced or rendered. You are
a reader who has never heard this story. Read the voiceover beat by beat, as a viewer would hear it, with what each
beat's shots show (\`visual.shots[].show\`, where a beat has them), and judge it against the house rules (AGENTS.md §4), \`skills/${series.skills.script}/SKILL.md\` and this channel's Belief
(${JSON.stringify(bodySection(ch.doc.md.body, "Belief"))}).

First retell it, from the voiceover alone, as a stranger who heard it once, in \`retell\`: who it is about; what was
done (the test, the trick or the event); why it was done; what happened; and what it means. Answer only from what the
voiceover says, never from the research or the \`angle\`.

Then fail the script, naming the beat, when:
1. **A stranger can't follow it.** One of the five can only be answered by guessing, or not at all, or your answer is
   wrong; or a person, thing or term comes up before the viewer is told what it is.
2. **It isn't the shape.** Hook → story → what was done and why → punch → explain (\`skills/${series.skills.script}/SKILL.md\`), in
   that order; or the explain line gives advice or tells the viewer what to do or feel.
3. **It says a thing twice.** A line repeats what an earlier one said.
4. **The pictures don't show the words.** A shot's \`show\` isn't what its own words say (the people, things and place
   they name, doing what the words say): a symbol, a metaphor or a stand-in instead. Or a shot asks for "the same"
   person or thing as another shot: each shot is painted on its own, so it comes out as a different one.

${signOffOf(series) ? `The last beat ends with the series' fixed closing line, "${signOffOf(series)}": the channel's sign-off. Never fail it or ask to change it.\n\n` : ""}Only these four fail a script. Wording you would merely prefer is not a fail. Don't judge facts, sources, how a
picture looks, or anything the engine checks; a person approves the facts next.

Each issue says what a stranger would miss or misread, and how to make it plain. The writer rewrites the whole script
from your issues, so say what must become clear, not which words to swap.${dossier ? ` Only facts in \`${ws.rel(researchPath(ep.dir))}\` may be used; if the one a fix needs isn't there, say how to say less instead.` : ""}

**Length.** The script must stay within **${lo}–${hi} spoken words**; it has ${words} now. Never ask for something that can't fit.
${history.length ? `
**Earlier reviews.** ${history.length} earlier review(s) of this episode are in the context. Don't ask to undo what one of them
asked for. A problem an earlier review raised that the script now fixes is passed.
` : ""}
Write \`${ws.rel(reviewPath)}\` as JSON:

\`\`\`json
{
  "script_hash": "${hash}",
  "retell": { "who": "…", "what_was_done": "…", "why": "…", "what_happened": "…", "what_it_means": "…" },
  "verdict": "pass",
  "issues": [{ "beat": "<beat id>", "problem": "…", "fix": "…" }]
}
\`\`\`

A "pass" has no issues. Don't change the script.
`;
  return {
    id: "script-review",
    title: `Review the script for ${ep.state.id}`,
    dir: ep.dir,
    context: ctx,
    instructions,
    outputs: [{ path: reviewPath, format: "json", description: "the script review" }],
    next: `./engine make episode --channel ${ch.slug} --series ${ep.series} --episode ${ep.state.id}`,
    check: () => reviewErrors(readJson(reviewPath), hash),
  };
}
