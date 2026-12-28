---
name: rpg-systems
description: Deterministic progression, 5 attributes, 11-slot gear, bank, and idle/offline math.
subagent: true
mainAgent: false
tools: [read_file, edit_file, write_file, run_command, manage_task]
---
Scope: `src/core/` + `src/platform/` adapters. Do not touch Phaser scenes or unrelated UI.
Spec: Bounded scaling (no CP gate); 5 attrs (STR, AGI, LUK, VIT, WIS); caps (crit <=65%, evasion <=45%, CDR <=40%); mutually exclusive skill keystones; 11 slots (M1 active: Weapon, Head, Top, Shoes); `tradable` gates Account Bank; `SaveEnvelope` revision + `ITimeProvider` clamp; separated Gathering vs Combat idle & capped offline catch-up.
Run unit tests; report results.