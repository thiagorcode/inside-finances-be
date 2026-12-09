#!/usr/bin/env python3
"""PreToolUse (Bash): bloqueia `git push` até os subagents security-reviewer e
infra-consistency-reviewer revisarem os commits que vão subir.

A aprovação fica em .claude/.review-ok (gitignored) com o SHA do HEAD revisado;
qualquer commit novo invalida a aprovação.
Saída: exit 0 = permite; exit 2 = bloqueia (stderr volta para o Claude).
"""
import json
import re
import subprocess
import sys
from pathlib import Path

# Só `git push` em posição de comando (início, após ; && || | ou nova linha) — texto em mensagens de commit não conta
PUSH_RE = re.compile(r"(?:^|[;&|\n])\s*git\s+(?:-C\s+\S+\s+)?push\b")


def git(*args: str) -> str:
    r = subprocess.run(["git", *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ""


def main() -> None:
    try:
        cmd = json.load(sys.stdin).get("tool_input", {}).get("command", "")
    except Exception:
        sys.exit(0)
    if not PUSH_RE.search(cmd):
        sys.exit(0)

    root = Path(git("rev-parse", "--show-toplevel") or ".")
    marker = root / ".claude" / ".review-ok"
    head = git("rev-parse", "HEAD")
    if head and marker.is_file() and marker.read_text().strip() == head:
        sys.exit(0)

    # shortcut: revisa o HEAD atual; `git push <remote> <outra-branch>` não é tratado à parte
    base = git("rev-parse", "--abbrev-ref", "@{u}") or "origin/prod"
    print(
        f"Push bloqueado: os commits {base}..HEAD ({head[:7]}) ainda não foram revisados.\n"
        "1. Rode em paralelo os subagents `security-reviewer` e `infra-consistency-reviewer`, "
        f"com escopo `git diff {base}...HEAD`.\n"
        "2. Se algum apontar achado 🔴 introduzido por esses commits, NÃO faça o push: "
        "mostre os achados ao usuário e pare.\n"
        "3. Caso contrário, resuma os achados ao usuário, grave a aprovação com "
        f"`git rev-parse HEAD > {marker.relative_to(root)}` e repita o push.",
        file=sys.stderr,
    )
    sys.exit(2)


if __name__ == "__main__":
    main()
