#!/bin/bash
# Checks that Plan.java matches the plan in index.html for every day and game combination.
set -euo pipefail
cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cat > "$T/Dump.java" <<'J'
package com.roadtothedunk.app;
public class Dump { public static void main(String[] a) { for (int g = 0; g < 4; g++) for (int d = 0; d < 7; d++) { StringBuilder s = new StringBuilder(g + " " + d);
  for (String k : Plan.KEYS) if (Plan.planned(k, d, (g & 1) > 0, (g & 2) > 0)) s.append(' ').append(k); System.out.println(s); } } }
J
javac -d "$T" src/com/roadtothedunk/app/Plan.java "$T/Dump.java" 2>/dev/null; java -cp "$T" com.roadtothedunk.app.Dump 2>/dev/null > "$T/java"
node -e '
const s=require("fs").readFileSync("../index.html","utf8"),P=eval("("+s.match(/const PLAN=(\{.*?\});/)[1]+")");
for(let g=0;g<4;g++)for(let i=0;i<7;i++){const G=[1,3].filter((_,n)=>g&(1<<n)),p=P[G.join("")],o=[g,i];
if(p[0][i]!==".")o.push("plyo");if(p[1][i]!==".")o.push("lift");if(i!==6)o.push("ball");if(G.includes(i)||p[2][i]==="x")o.push("prac");console.log(o.join(" "))}' > "$T/js"
diff "$T/java" "$T/js" && echo "plan matches on $(wc -l < "$T/js") days"
