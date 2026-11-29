# AGENTS.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State assumptions that affect scope or behavior. Resolve routine,
  reversible choices using the project documents.
- Ask when a material requirement or acceptance criterion is unclear.
- Prefer the simplest approach that satisfies the agreed scope.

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

## 5. Project-Specific Instructions: TradeFlow

This repository is built one roadmap step at a time, by a single
developer working with an AI coding agent.

- Implement **one unchecked roadmap item at a time**.
  Run the item check and applicable local checks.
  Run the phase test when implementing the final item in a phase.
- Report what passed and how the human can verify the item. Wait for
  human verification before proceeding to the next item.
- Once the human confirms the result, **propose a Conventional Commit
  message**. The human marks the item complete, reviews, stages,
  commits, and pushes.
- Keep ordinary dropdowns non-modal so opening them does not lock page
  scrolling. When adding or changing dropdowns, verify background page
  scrolling, dropdown-list scrolling, keyboard selection, and dismissal.
