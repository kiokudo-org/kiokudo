from __future__ import annotations

from openprogram.agentic_programming import llm

from openprogram.agentic_programming.function import agentic_function


@agentic_function()
def rank_ideas(ideas: str, novelty_results: str) -> str:
    """Rank research ideas by overall promise.

    Consider: novelty, feasibility, potential impact, risk.
    Weight novelty and feasibility highest — a brilliant but infeasible
    idea is worse than a solid, executable one.

    Output JSON:
    {"ranking": [{"rank": 1, "title": "...", "score": 8.5,
                  "reasoning": "why this ranks here"}]}
    

    """
    return llm(prompt=[
        {"type": "text", "text": (
            f"Ideas:\n{ideas}\n\n"
            f"Novelty assessments:\n{novelty_results}"
        )},
    ])
