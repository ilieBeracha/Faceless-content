/**
 * Write three, pick one. An API writer drafts the script three times, each with a different hook and ending, and a
 * judge scores the three (could a stranger retell it, does the hook make you want the rest, does the punch land, does
 * the explain line say what it means) and picks the clearest. The pick becomes script.json and goes through the script review and the fact-check as before.
 * The drafts and the judge's scores stay in the episode's script-drafts/ folder.
 */
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { bodySection } from "../core/markdown.ts";
import { ContextBundle } from "../core/context.ts";
import { EngineError } from "../core/errors.ts";
import { runTask, type LlmProviderName, type Task } from "../core/tasks.ts";
import { readJson } from "../core/util.ts";
import type { Workspace } from "../core/workspace.ts";
import type { Script } from "../skills/write-script/schema.ts";
import type { EpisodeRef } from "./episode.ts";
import { researchPath } from "./research.ts";
import { endsWithSignOff, signOffOf, type SeriesData } from "./script-check.ts";

/** How many drafts an API writer writes before the judge picks one. */
export const DRAFTS = 3;

export function draftPaths(episodeDir: string) {
  const dir = join(episodeDir, "script-drafts");
  return { dir, draft: (n: number) => join(dir, `script-${n}.json`), pick: join(dir, "pick.json") };
}

const score = z.number().int().min(1).max(5);
export const pickSchema = z
  .object({
    schema: z.literal("script-pick/v1"),
    scores: z
      .array(
        z
          .object({
            draft: z.number().int().min(1),
            clear: score.describe("a stranger could retell who, what was done, why, what happened and what it means"),
            hook: score.describe("the first sentence is a surprising fact that makes you want the rest"),
            punch: score.describe("what happened lands in a short line"),
            explain: score.describe("one plain sentence says what it means, without advice"),
            note: z.string().min(1).max(400),
          })
          .strict(),
      )
      .min(1),
    pick: z.number().int().min(1),
    why: z.string().min(1).max(600),
  })
  .strict();
export type ScriptPick = z.infer<typeof pickSchema>;

/** Problems with a judge's answer for `n` drafts (empty when it is usable). */
export function pickErrors(value: unknown, n: number): string[] {
  const r = pickSchema.safeParse(value);
  if (!r.success) return r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
  const errors: string[] = [];
  const drafts = r.data.scores.map((s) => s.draft).sort((a, b) => a - b);
  if (drafts.join(",") !== Array.from({ length: n }, (_, i) => i + 1).join(",")) errors.push(`"scores" must score each draft 1–${n} exactly once`);
  if (r.data.pick > n) errors.push(`"pick" must be one of the drafts, 1–${n}`);
  return errors;
}

/** The first and the last sentence of a script: what a later draft must do differently. */
export function hookAndEnding(script: Script, signOff: string | null = null): { hook: string; ending: string } {
  const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const first = sentences(script.beats[0]?.voiceover ?? "");
  const last = sentences(script.beats[script.beats.length - 1]?.voiceover ?? "");
  // The series' fixed sign-off is not the ending: the story's last line is the one before it.
  if (signOff && last.length > 1 && endsWithSignOff(`x ${last[last.length - 1]}`, signOff)) last.pop();
  return { hook: first[0] ?? "", ending: last[last.length - 1] ?? "" };
}

/** The judge: the three drafts, the house rules and this channel's files; it scores them and picks one. */
export function pickTask(ws: Workspace, ep: EpisodeRef, series: SeriesData, n: number): Task {
  const ch = ep.channel;
  const paths = draftPaths(ep.dir);
  const ctx = new ContextBundle(ws, { purpose: "script pick", channel: ch.slug, series: ep.series, skills: [series.skills.script] });
  ctx.addFile(ws.rel(ch.doc.abs), "channel");
  ctx.addFile(ws.rel(ch.series.get(ep.series)!.abs), "channel");
  ctx.addFile(`skills/${series.skills.script}/SKILL.md`, "skill");
  if (existsSync(researchPath(ep.dir))) ctx.addFile(ws.rel(researchPath(ep.dir)), "channel");
  for (let k = 1; k <= n; k++) ctx.addFile(ws.rel(paths.draft(k)), "channel");
  const instructions = `
${n} drafts of the same episode's script are in the context (\`${ws.rel(paths.draft(1))}\` … \`${ws.rel(paths.draft(n))}\`). They tell the same
story from the same facts with different hooks and endings. Read each one's voiceover beat by beat, as a viewer who has
never heard the story would hear it, and score it 1–5 on each of these:

- **clear**: after one listen, a stranger could retell who it is about, what was done, why, what happened and what it
  means, without guessing. This matters most.
- **hook**: the first sentence is the most surprising true fact, and makes you want the rest.
- **punch**: what happened lands in a short line.
- **explain**: one plain sentence says what it means. Advice, a moral or a pep talk scores 1.

${signOffOf(series) ? `Every draft ends with the series' fixed closing line, "${signOffOf(series)}": it is the same in all of them; don't score it.\n` : ""}Judge against the channel's Belief (${JSON.stringify(bodySection(ch.doc.md.body, "Belief"))}) and \`skills/${series.skills.script}/SKILL.md\`.
Don't judge facts or sources: a person checks them next, and every draft uses the same research.

Pick the clearest one; between equally clear drafts, the one with the better hook and punch. Say in one note per draft what is strongest and weakest, quoting its lines.

Write \`${ws.rel(paths.pick)}\` as JSON:

\`\`\`json
{
  "schema": "script-pick/v1",
  "scores": [{ "draft": 1, "clear": 5, "hook": 4, "punch": 3, "explain": 4, "note": "…" }],
  "pick": 1,
  "why": "…"
}
\`\`\`

Don't change the drafts.
`;
  return {
    id: "script-pick",
    title: `Pick the best of ${n} scripts for ${ep.state.id}`,
    dir: ep.dir,
    context: ctx,
    instructions,
    outputs: [{ path: paths.pick, format: "json", description: "the judge's scores and pick" }],
    next: `./engine make episode --channel ${ch.slug} --series ${ep.series} --episode ${ep.state.id}`,
    check: () => pickErrors(readJson(paths.pick), n),
  };
}

/** A draft-writing task: the script task, writing to `out`, told which hooks and endings the earlier drafts used. */
export type DraftTask = (out: string, draft: { n: number; of: number; earlier: { hook: string; ending: string }[] }) => Task;

/** Write DRAFTS drafts with an API writer, have it judge them, and put the pick in script.json. */
export async function writeAndPick(ws: Workspace, ep: EpisodeRef, series: SeriesData, llm: Exclude<LlmProviderName, "agent">, draftTask: DraftTask, log: (l: string) => void): Promise<ScriptPick> {
  const paths = draftPaths(ep.dir);
  const earlier: { hook: string; ending: string }[] = [];
  for (let n = 1; n <= DRAFTS; n++) {
    log(`• script: writing draft ${n} of ${DRAFTS} (${llm})`);
    await runTask(ws, draftTask(paths.draft(n), { n, of: DRAFTS, earlier: [...earlier] }), llm);
    earlier.push(hookAndEnding(readJson<Script>(paths.draft(n)), signOffOf(series)));
  }
  log(`• script: judging the ${DRAFTS} drafts (${llm})`);
  await runTask(ws, pickTask(ws, ep, series, DRAFTS), llm);
  const raw = readJson(paths.pick);
  const errors = pickErrors(raw, DRAFTS);
  if (errors.length) throw new EngineError(`The judge's pick is not usable: ${errors.join("; ")}`);
  const pick = pickSchema.parse(raw);
  for (const s of [...pick.scores].sort((a, b) => a.draft - b.draft)) log(`  ↳ draft ${s.draft}: clear ${s.clear}, hook ${s.hook}, punch ${s.punch}, explain ${s.explain}: "${earlier[s.draft - 1].hook}" … "${earlier[s.draft - 1].ending}"`);
  log(`• script: picked draft ${pick.pick}: ${pick.why}`);
  copyFileSync(paths.draft(pick.pick), join(ep.dir, "script.json"));
  return pick;
}
