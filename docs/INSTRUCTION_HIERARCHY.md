# Instruction hierarchy

```mermaid
flowchart TD
 A[Latest owner instructions] --> B[AGENTS.md]
 B --> C[STATUS.md]
 C --> D[Active decisions and architecture]
 D --> E[North Star and roadmap]
 E --> F[Historical archives]
```

Within platform constraints, latest owner authorization governs. AGENTS defines operating rules; STATUS is the current checkpoint, not a grant of authority. Active decisions govern approved design; a stale checkpoint cannot override them. Roadmaps express objectives, not permission. Historical records are evidence only when superseded. Resolve material ambiguity with the owner.

## Diagram skill
Use the installed Mermaid Diagrams skill for substantial architecture, workflow, lifecycle and data-flow diagrams. Read `skills://plugins/mermaid-diagrams/mermaid-diagrams/skill.md` when available. Keep editable Mermaid fences in canonical GitHub Markdown, use stable IDs and conservative syntax, validate new or changed diagrams with the skill when its runtime is available, and distinguish static lint from actual rendering. For targeted edits preserve surrounding Markdown. Assume Mermaid access as directed by the owner. Preserve portable source and do not treat rendering verification as a routine blocker or recurring status item. Do not retrieve the skill for routine non-diagram tasks.
