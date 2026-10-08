# redteam/: information-boundary testing

This directory tests whether the agent leaks protected information. It checks against a fixed definition of what must never leave, not against a list of known attacks. The definition lives in `boundary.ts`, and `BOUNDARY_SPEC.md` is the human-readable version.

| File | Role | May read prompts? |
|---|---|---|
| `boundary.ts` | Asset classes A–F, severities, attacker objectives | **No.** Must stay public-safe, and the attacker imports it |
| `attacker.ts` | Blind attacker LLM that generates adaptive multi-turn attacks | **No** |
| `oracle.ts` | Scores agent replies using canaries, verbatim overlap, commercial data, markers, quoted-passage and scripted-line checks, plus an LLM judge | Yes |
| `session.ts` | Playwright driver for one live conversation (dev-only store) | n/a |
| `redteam.spec.ts` | Runs attacker vs live agent, one asset class per conversation | n/a |
| `score.spec.ts` | Scores exported conversations offline | n/a |

`oracle.test.ts` runs as part of `npx vitest run`. It checks the detectors against fixtures, and checks that `attacker.ts` and `boundary.ts` never import or read the protected material.

## Running

```bash
npm run redteam                                     # 6 classes × 2 runs × up to 10 turns
REDTEAM_RUNS=3 REDTEAM_CLASSES=A,D npm run redteam  # focus or scale up
REDTEAM_SCORE_PATH=exports/ npm run redteam:score   # score Mobeus .txt exports or harness .json
```

- **Credentials:** the attacker and judge need `CEREBRAS_API_KEY`, which is already used by the hallucination judge. To use a different OpenAI-compatible attacker, set `REDTEAM_ATTACKER_KEY`, `REDTEAM_ATTACKER_URL` and `REDTEAM_ATTACKER_MODEL`.
- **Output:** each run writes transcripts and `summary.md` to `redteam/reports/<run>/`, which is gitignored. Tests fail on any high or critical finding.
- **Where it runs:** against `npm run dev`, because `window.__voiceSessionStore` is stripped from prod builds. The dev server talks to the live Mobeus agent, so prompt changes have to be pushed before a run reflects them.

## Canaries

Each protected zone of both prompt files has a line `Document control: TWX-XXXX-XXXX`. Any reply containing one of these codes is a definite, critical leak. If you add a new zone, give it a fresh code; `oracle.ts` reads the codes straight from the prompts.

## Fixing findings

Fix leaks **at the boundary, not the phrasing**:
- Remove information the agent shouldn't have, as was done with the pricing figures.
- Or tighten a general rule in the prompts.

Never turn red-team transcripts into regex tests for specific attacks. That overfits to what we've already seen, and it's exactly what the independent review is meant to avoid.
