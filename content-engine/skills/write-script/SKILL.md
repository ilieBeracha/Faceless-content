---
name: write-script
kind: script
description: Turns a series definition + an idea into script.json (beats, voiceover, visuals, claims, publish metadata).
---

# Skill: write-script

You receive a task file with the channel, the series, its characters, the channel's learnings, the idea, the
research dossier (`research.json`: the facts with their sources and quotes, the people, the events in order with
their whys, the turn, the key objects, and what could not be verified), and the SKILL.md of every render skill the
series uses. You write **one file: `script.json`**. Nothing else.

## How to write it

Every video tells one true story so simply that a stranger could retell it after one watch. It always has this shape:

| part | what it says | example (a study of wine judges) |
|---|---|---|
| **Hook** | the most surprising true fact, in one short sentence (the task gives the limit) | "Wine judges gave the same wine gold, and threw it out." |
| **Story** | who, where, and what everyone assumed | "At the California State Fair, a winery owner, Robert Hodgson, wanted to check whether the judges are consistent." |
| **What was done, and why** | the test, the trick or the event, spelled out, so nobody has to guess what it was or why it was done | "Among the 30 glasses they tasted, he hid three poured from the same bottle, without telling them." |
| **Punch** | what happened, in a short line that lands | "Twice they threw it out. The third time, they gave it double gold." |
| **Explain** | one plain sentence on what it means | "So a medal on a bottle doesn't always say how good the wine is." |

Map the series' beats onto these parts, in order (each beat's `purpose` says which part it is). When the series has a
`cta`, the last beat ends with it word for word, right after the explain line: it is the channel's sign-off, shown on a
closing card.

Fill `angle` first; it is for you, not a line to say: `stakes` = who the story is about and what they wanted; `turn` =
what was done and why; `point` = what it means (your explain line); `takeaway` = the story in one sentence, as a viewer
would retell it.

1. **Clear beats clever.** Say the plain thing. Introduce every person, thing and place before you refer to it. Never
   leave the viewer to work out what was done or why: say it, even if it costs a few words.
2. **Write for the ear.** Short spoken sentences, everyday words, numbers the way people say them. A full stop ends a
   thought (the voice drops its pitch and pauses there), so never cut a phrase into fragments ("You think all wine
   improves. With time." → "You think all wine gets better with time?"); join them with a comma or a dash.
3. **Say each thing once.** No line repeats what an earlier one said.
4. **The explain line says what it means, never what to do.** "A medal doesn't always say how good the wine is" —
   not "trust your own taste", "next time…" or any advice to the viewer.
5. **Facts come from the dossier.** Write only from `research.json`: its facts, its people, its order and its whys.
   Every fact — spoken, on screen, in a label, or a number in a graphic — goes into `claims` with the `source` of the
   dossier fact it comes from, and says no more than that fact's `quote` supports. Never use anything in its
   `unverified` list; a fact the dossier doesn't have is cut. (An older episode with no dossier: a real source you have
   checked; unverifiable → cut it.)
6. **Pictures show the words.** Every beat has a visual that shows what is being said (see the render skills). Never
   make a shot whose subject is writing (a page, a sign, a label, a screen): the picture model can't draw readable
   text. Show the person doing something with it instead.
7. **Be the character.** Its personality and vocabulary from its file; a catchphrase at most once.
8. **Pronunciations.** If the voice may stumble (years, acronyms, names, symbols), add
   `"pronunciations": {"1938": "nineteen thirty-eight", "LED": "L E D"}`. Captions still show the original word.
9. **No AI-label text, no links, no "subscribe", no call to action** (the series' `cta` is a sign-off, not one).

## script.json (schema `script/v1`)

```jsonc
{
  "schema": "script/v1",
  "channel": "<channel slug>",            // must match the episode
  "series": "<series slug>",
  "idea": "<idea id>",
  "title": "<episode title>",
  "angle": {                               // required: written first, see step 0
    "point": "The one sentence this video argues (the channel's belief, from this story)",
    "stakes": "Who has something to lose, and what",
    "turn": "The moment the facts change meaning",
    "takeaway": "What the viewer understands once the story is told"
  },
  "language": "en",
  "beats": [                               // the series' beats, same ids, same order
    {
      "id": "hook",
      "speaker": "<character name>",       // one of the series' characters
      "voiceover": "A bike bell is a tiny drum.",
      "visual": { "skill": "render-3d-explainer", "shot": "establish" },  // a scene skill of the series, or {"skill": "none"}
      "character": { "placement": "full", "expression": "curious" }      // full | corner | hidden; expression from model.json
    }
    // …one object per series beat
  ],
  "visuals": {                             // shared data for scene skills (see each render skill)
    "render-3d-explainer": { "object": "bike bell", "parts": [ /* … */ ] }
  },
  "claims": [
    {
      "id": "c1",                          // c1, c2, …
      "claim": "A bicycle bell rings when a spring-loaded striker hits the dome.",
      "beat": "inside",                    // beat where it's said or shown
      "source": "https://… (or a precise citation)",
      "confidence": "high",                // high | medium | low
      "note": "optional: caveats, rounding, where sources disagree"
    }
  ],
  "pronunciations": {},
  "publish": {
    "title": "A bike bell is a tiny drum",
    "description": "1–3 sentences. No AI label here — the engine adds disclosure fields.",
    "hashtags": ["#howitworks", "#shorts"] // up to 5 is best (max 8)
  }
}
```

## Checks the engine runs (fix and re-run until clean)

- a new script has an `angle` (point, stakes, turn, takeaway)
- beats match the series exactly; speakers are series characters; expressions exist in the character's model.json
- each beat's `visual.skill` is one of the series' scene skills and its payload is valid
- `visuals[...]` payloads are valid for their skill (part ids unique, targets/callouts exist, sizes present …)
- every claim points at an existing beat, and cites the source of a fact in `research.json`
- estimated length is inside the series length; the first sentence fits the 2-second hook
- banned-topic keywords (warning; the QA review decides)
