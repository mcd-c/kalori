# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## VibeUE

The editor drives itself through Unreal 5.8's native MCP endpoint, expanded by the
VibeUE plugin in `animatedChessGame/Plugins/VibeUE` (gitignored; re-clone with the
command in `.gitignore`). `.mcp.json` points at `http://127.0.0.1:8000/mcp`, which
the editor serves only while it is open.

Its agent guide is imported rather than copied, so it refreshes with the plugin
instead of going stale in this file:

@animatedChessGame/Plugins/VibeUE/Content/samples/AGENTS.md.sample

## Skills

`.claude/skills/` holds the packs from witnesstodark/mr-mak-workspace (MIT) alongside
graphify. Claude Code discovers them on its own; this section only says which ones
earn their keep here, because most of the set targets a different pipeline.

Reach for these:

- **game-animation-integration** — clip integration, gait phase at transitions, event
  binding. It addresses the open stop-clip problem directly: it says a longer crossfade
  alone will not fix a foot swap, and to match gait phase at the handoff instead.
- **gameplay-visual-review** — treat native capture as the evidence. Earns its place
  because automated checks in this project have four times passed a visibly wrong
  scene (invisible pieces, armies facing the wrong way twice, frozen bodies).
  "Counters, hashes and saved values can prove wiring. They do not prove visual quality."
- **plan**, **feature-handoff** — scoping and handoff.
- **materials-to-game**, **game-vfx-workflow**, **game-ui-workflow**,
  **game-level-design**, **game-audio-workflow**, **3d-production-routing** —
  per-domain workflows, engine-agnostic.
- **blender-game-animation**, **motion-reference-workflow**,
  **character-sheet-pipeline**, **image-reference-workflow** — authoring motion and
  references upstream of import. These assume Blender.

These need tooling this project does not have, so do not route work to them without
setting that up first: **fal-ai-generation** (`FAL_KEY`), **higgsfield-workflow**
(Higgsfield CLI), **voice-dictation-setup** (local Whisper), **workspace-authoring**
(the Mr. Mak workspace layout), **img2threejs** (a self-contained Apache-2.0 Three.js
reconstruction pipeline, unrelated to Unreal; its upstream contributor rules are kept
as `CLAUDE.upstream.md` so they are not auto-loaded as instructions for this project).
