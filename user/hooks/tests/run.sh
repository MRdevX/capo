#!/bin/zsh
# Run outbound-gate.sh against tests/outbound-gate.cases. Exit 1 on any mismatch.
set -u
here=${0:A:h}
tmp=$(mktemp -d) && trap 'rm -rf $tmp' EXIT
print "security/*" > $tmp/auto-branches
for b in main security/x; do
  d=$tmp/${b:t}; git init -q -b $b $d
done
fail=0 n=0
while IFS=$'\t' read -r want cmd; do
  [[ -z $want || $want == \#* ]] && continue
  cmd=${cmd//\{TMP\}/$tmp/main}; cmd=${cmd//\{SEC\}/$tmp/x}; cmd=${cmd//\\n/$'\n'}
  got=$(jq -n --arg c "$cmd" --arg cwd "$tmp/main" '{tool_input: {command: $c}, cwd: $cwd}' \
    | OUTBOUND_GATE_AUTO_BRANCHES=$tmp/auto-branches $here/../outbound-gate.sh | jq -r '.hookSpecificOutput.permissionDecision // "pass"')
  n=$((n + 1))
  [[ ${got:-pass} == $want ]] || { fail=1; print -r -- "FAIL want=$want got=${got:-pass}: $cmd"; }
done < $here/outbound-gate.cases
(( fail )) && exit 1
print "outbound-gate: $n cases ok"
