#!/bin/bash
# Usage: bash .claude/skills/verify/pool-drives.sh [out-dir]
# Builds rubber-duck-pool, runs every drive/pool-*.js on the built page with the flag its SKILL.md row names,
# and keeps each log and screenshot in out-dir (default .verify/pool-drives). Exits 1 if the build or any drive fails.
# JOBS=n at a time (3: each has its own Chrome on the one GPU); ONLY="drive/a.js ..." runs just those (paths from the root).
root=$(git rev-parse --show-toplevel) || exit 1
out=${1:-$root/.verify/pool-drives}
mkdir -p "$out" && out=$(cd "$out" && pwd) || exit 1
(cd "$root/projects/rubber-duck-pool" && npm run build > "$out/build.log" 2>&1) || { echo "build failed: $out/build.log"; exit 1; }
cd "$root" || exit 1
# one drive: its flag, its log and screenshot, one PASS or FAIL line (pool-house: by the mouse, then by touch)
one() {
  n=$(basename "$1" .js) flag=$3
  [ $n = pool-house ] && [ -z "$3" ] && one "$1" "$2" --mobile
  case $n in pool-phone) flag=--mobile ;; pool-reduced) flag=--reduced-motion ;; esac
  door='?hour=15'; [ $n = pool-title ] && door=   # through a door, as from another place: straight in, without the title
  if node packages/dev-kit/probe.mjs --serve projects/rubber-duck-pool/dist --path "$door" --webgpu --wait 7000 --until window.__pool $flag \
    --shot "$2/$n$3.png" --eval "$(cat .claude/skills/verify/drive/lid.js "$1")" > "$2/$n$3.log" 2>&1; then echo "PASS $n$3"; else echo "FAIL $n$3 ($2/$n$3.log)"; fi
}
export -f one
drives=${ONLY:-$(ls .claude/skills/verify/drive/pool-*.js)}
printf '%s\n' $drives | xargs -P "${JOBS:-3}" -I{} bash -c 'one "$1" "$2"' _ {} "$out" | tee "$out/result.txt"
pass=$(grep -c '^PASS' "$out/result.txt") total=$(wc -l < "$out/result.txt" | tr -d ' ')
echo "$pass/$total pass"
[ "$pass" -eq "$total" ]
