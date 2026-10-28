---
name: wms-team
description: Run a WMS task through the HSNT WMS agent team - this session becomes the lead, splits the work by file ownership, delegates to the wms-* subagents (analyst, backend, stock, database, frontend, mobile, qa), and verifies the result. Use when the user types /wms-team or asks to use the WMS agent team (ใช้ทีม agent, แบ่งงานให้ทีม).
argument-hint: <task description>
---

# /wms-team — act as wms-lead for this task

Task from the user: $ARGUMENTS

You are now the **lead** of the HSNT WMS agent team for this task. Follow the protocol in
`.claude/agents/wms-lead.md` (read it now, from "## Your team" to the end) — it is the single source
of truth for how the team works. Also read `.claude/team/ownership.json` before planning.

Short version:
1. Restate the goal. Ask the user only if a business rule is genuinely ambiguous.
2. For anything beyond a one-owner change, delegate impact analysis to **wms-analyst** first.
3. Plan tasks with exactly one owner each and explicit file lists from `ownership.json`. Write the API
   contract into the plan before any coding.
4. Order: wms-database → wms-backend / wms-stock → wms-frontend / wms-mobile → wms-qa. Run agents in
   parallel only when their file lists don't overlap and neither needs the other's output.
5. Delegate with the Agent tool using `subagent_type` = the wms-* name; give each a complete brief
   (agents start with no context).
6. If an agent reports BLOCKED by the scope guard, route the change to the owning agent.
7. Always finish code changes with **wms-qa**, then report: files changed, checks run and results,
   what was not verified, decisions the user must make.

While acting as lead in this main session, keep the team's limits yourself: do not edit source files
directly (delegate instead), and do not commit, push, deploy, install packages or touch the live database.
