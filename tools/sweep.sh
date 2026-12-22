#!/bin/sh
# Walks a bot to every point of a map over a range of seeds, four at a time. Usage: sh tools/sweep.sh <map> <first> <last>
seq "$2" "$3" | xargs -P 4 -I{} sh -c "node tools/walk.ts $1 {} | sed 's/^/seed {} /'" > "results-raw/w-$1.txt"
sum() { grep -o "[0-9]* $1" "results-raw/w-$2.txt" | awk '{s+=$1} END {print s+0}'; }
echo "$1: $(sum trips $1) trips, $(sum failed $1) failed, $(sum late $1) late, $(grep -o 'pause [0-9.]*s' "results-raw/w-$1.txt" | sort -V | tail -1)"
grep -E "ended|no route" "results-raw/w-$1.txt" | head -8
exit 0
