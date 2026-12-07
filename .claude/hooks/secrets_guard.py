#!/usr/bin/env python3
"""PreToolUse guardrail: impede que segredos sejam lidos, escritos ou commitados.

Saída: exit 0 = permite; exit 2 = bloqueia (stderr volta para o Claude como motivo).
Somente stdlib. Para ajustar falsos positivos, edite PLACEHOLDER_HINTS ou os padrões abaixo.
"""
import json
import os
import re
import shlex
import subprocess
import sys

SELF = ".claude/hooks/secrets_guard.py"

# ---------- caminhos sensíveis ----------
SAFE_SUFFIXES = (".example", ".sample", ".template")


def is_sensitive_path(path: str) -> bool:
    if not path:
        return False
    p = path.strip().strip("'\"")
    name = os.path.basename(p.rstrip("/"))
    if name.endswith(SAFE_SUFFIXES):
        return False
    if name == ".env" or name.startswith(".env."):
        return True
    if name.endswith((".pem", ".key", ".p12", ".pfx")) or name.startswith("id_rsa") or name.startswith("id_ed25519"):
        return True
    norm = p.replace("\\", "/")
    return "/.kube/config" in norm or norm.endswith(".kube/config") or "/.aws/credentials" in norm


# ---------- padrões de conteúdo ----------
# (montados para não casarem com o próprio arquivo)
HIGH_CONFIDENCE = [
    ("chave privada", re.compile(r"-----BEGIN[ A-Z]*PRIVATE" + r" KEY-----")),
    ("AWS access key", re.compile(r"\b(AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("GitHub token", re.compile(r"\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{50,}\b")),
    ("Slack token", re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_\-]{35}\b")),
    ("Anthropic/OpenAI key", re.compile(r"\bsk-(ant-)?[A-Za-z0-9_\-]{32,}\b")),
    ("JWT literal", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")),
    ("connection string com senha", re.compile(r"\b(mysql|postgres(ql)?|mongodb(\+srv)?|redis|amqp)://[^:/\s'\"]+:[^@\s'\"$<{]{3,}@")),
]

SECRET_KEY = r"[A-Za-z0-9_.-]*(?:password|passwd|pwd|secret|token|api[_-]?key|jwt[_-]?key|private[_-]?key|access[_-]?key)[A-Za-z0-9_.-]*"
# código: só literais entre aspas;  config (yaml/env/json/etc.): qualquer valor
ASSIGN_QUOTED = re.compile(r"(?i)\b(" + SECRET_KEY + r")\b['\"]?\s*[:=]\s*['\"`]([^\s'\"`]{8,})['\"`]")
ASSIGN_ANY = re.compile(r"(?i)^\s*-?\s*['\"]?(" + SECRET_KEY + r")['\"]?\s*[:=]\s*['\"]?([^\s'\"#]{8,})")

PLACEHOLDER_HINTS = (
    "${", "{{", "$(", "<", "process.env", "configservice", "changeme", "change_me", "example",
    "your_", "your-", "xxx", "***", "placeholder", "dummy", "fake", "redacted", "secretkeyref",
    "valuefrom", "env(", "getenv",
)
CODE_EXT = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py")
TEST_HINTS = (".spec.", ".test.", "/test/", "/__tests__/", "e2e")


def is_placeholder(value: str) -> bool:
    v = value.lower()
    return any(h in v for h in PLACEHOLDER_HINTS)


def scan(text: str, path: str = "") -> list:
    """Retorna lista de achados (descrição) para o texto informado."""
    if not text or path.replace("\\", "/").endswith(SELF):
        return []
    findings = []
    for label, rx in HIGH_CONFIDENCE:
        if rx.search(text):
            findings.append(label)
    lower_path = path.lower()
    if any(h in lower_path for h in TEST_HINTS):
        return findings  # senhas fake em testes são aceitas; tokens reais não
    is_code = lower_path.endswith(CODE_EXT)
    for line in text.splitlines():
        m = ASSIGN_QUOTED.search(line) or (None if is_code else ASSIGN_ANY.search(line))
        if m and not is_placeholder(m.group(2)):
            findings.append(f"valor literal para '{m.group(1)}'")
    return sorted(set(findings))


def scan_diff(diff: str) -> list:
    findings, current, added = [], "", []

    def flush():
        if added:
            findings.extend(f"{current}: {f}" for f in scan("\n".join(added), current))

    for line in diff.splitlines():
        if line.startswith("+++ "):
            flush()
            current, added = line[4:].removeprefix("b/"), []
        elif line.startswith("+") and not line.startswith("+++"):
            added.append(line[1:])
    flush()
    return findings


def git(*args: str) -> str:
    try:
        return subprocess.run(["git", *args], capture_output=True, text=True, timeout=20).stdout
    except Exception:
        return ""


# ---------- Bash ----------
READ_OK_CMDS = {"ls", "test", "[", "stat", "file", "echo"}


def check_bash(cmd: str) -> str:
    for segment in re.split(r"&&|\|\||;|\|", cmd):
        try:
            tokens = shlex.split(segment)
        except ValueError:
            tokens = segment.split()
        if not tokens:
            continue
        head = os.path.basename(tokens[0])
        if head == "printenv" or (head == "env" and len(tokens) == 1):
            return "imprimir variáveis de ambiente pode expor segredos"
        if head == "kubectl" and "get" in tokens and any(t.startswith("secret") for t in tokens) \
                and any(t in ("-o", "--output") or t.startswith(("-o=", "--output=", "-oyaml", "-ojson")) for t in tokens):
            return "ler o conteúdo de Secrets do Kubernetes expõe credenciais"
        if head == "git" and "commit" in tokens:
            continue  # mensagem de commit pode citar ".env"; o conteúdo é checado abaixo
        if head not in READ_OK_CMDS and any(is_sensitive_path(t) for t in tokens[1:]):
            return "o comando acessa um arquivo de segredos (.env/chave privada)"

    if re.search(r"\bgit\s+(-C\s+\S+\s+)?commit\b", cmd):
        diff = git("diff", "--cached")
        if re.search(r"\s(-a|--all|-[a-zA-Z]*a[a-zA-Z]*)\b", cmd):
            diff += git("diff")
        found = scan_diff(diff)
        if found:
            return "o commit contém possíveis segredos:\n  - " + "\n  - ".join(found)
    if re.search(r"\bgit\s+(-C\s+\S+\s+)?push\b", cmd):
        found = scan_diff(git("diff", "@{u}..HEAD"))
        if found:
            return "o push contém possíveis segredos:\n  - " + "\n  - ".join(found)
    return ""


def block(reason: str) -> None:
    print(
        f"🔒 Bloqueado pelo guardrail de segredos: {reason}\n"
        "Use variáveis de ambiente (lidas via ApiConfigService), registre a variável em "
        "server/.env.example e server/.env.docker.example com valor placeholder, e nunca "
        "leia/imprima arquivos .env reais.",
        file=sys.stderr,
    )
    sys.exit(2)


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except Exception:
        sys.exit(0)
    tool = data.get("tool_name", "")
    ti = data.get("tool_input", {}) or {}

    if tool == "Bash":
        reason = check_bash(ti.get("command", ""))
        if reason:
            block(reason)
        sys.exit(0)

    path = ti.get("file_path") or ti.get("path") or ti.get("notebook_path") or ""
    if is_sensitive_path(path) or (tool == "Grep" and is_sensitive_path(ti.get("glob", ""))):
        block(f"acesso a arquivo sensível '{path or ti.get('glob')}'")

    texts = []
    if tool == "Write":
        texts.append(ti.get("content", ""))
    elif tool == "Edit":
        texts.append(ti.get("new_string", ""))
    elif tool == "MultiEdit":
        texts.extend(e.get("new_string", "") for e in ti.get("edits", []) or [])
    found = scan("\n".join(texts), path)
    if found:
        block(f"conteúdo escrito em '{path}' parece conter segredos: " + "; ".join(found))
    sys.exit(0)


if __name__ == "__main__":
    main()
