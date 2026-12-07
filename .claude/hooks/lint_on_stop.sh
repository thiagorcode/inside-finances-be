#!/usr/bin/env bash
# Stop hook: roda ESLint (--fix) nos .ts alterados em server/ ao final de um turno.
# exit 2 => Claude recebe os erros e continua corrigindo; na 2ª tentativa só avisa (anti-loop).
set -uo pipefail

input="$(cat)"
stop_hook_active="$(printf '%s' "$input" | jq -r '.stop_hook_active // false' 2>/dev/null || echo false)"

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null)}"
cd "$root" || exit 0

mapfile -t files < <(
  { git diff --name-only HEAD 2>/dev/null; git ls-files --others --exclude-standard 2>/dev/null; } \
    | grep -E '^server/(src|test)/.*\.ts$' | sort -u
)

targets=()
for f in "${files[@]}"; do
  [[ -f "$f" ]] && targets+=("${f#server/}")
done
[[ ${#targets[@]} -eq 0 ]] && exit 0

# Node via nvm, caso o shell do hook não o tenha no PATH
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  # shellcheck disable=SC1091
  [[ -s "$NVM_DIR/nvm.sh" ]] && source "$NVM_DIR/nvm.sh" >/dev/null 2>&1
fi

cd server || exit 0
if ! command -v node >/dev/null 2>&1 || [[ ! -x node_modules/.bin/eslint ]]; then
  echo '{"systemMessage":"lint hook: node/eslint indisponível — lint não executado."}'
  exit 0
fi

output="$(node_modules/.bin/eslint --fix "${targets[@]}" 2>&1)"
status=$?
[[ $status -eq 0 ]] && exit 0

if [[ "$stop_hook_active" == "true" ]]; then
  jq -n --arg out "$output" '{systemMessage: ("lint hook: ainda há erros de ESLint após a tentativa de correção:\n" + $out)}'
  exit 0
fi

{
  echo "ESLint falhou nos arquivos alterados (já rodado com --fix). Corrija os erros abaixo:"
  echo "$output"
} >&2
exit 2
