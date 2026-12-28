#!/bin/bash
# Checks that Plan.java matches the plan in index.html for every day and game combination.
set -euo pipefail
cd "$(dirname "$0")/.."; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cat > "$T/Dump.java" <<'J'
package com.roadtothedunk.app;
public class Dump { public static void main(String[] a) { for (int g = 0; g < 4; g++) for (int d = 0; d < 7; d++) { StringBuilder s = new StringBuilder(g + " " + d);
  for (String k : Plan.KEYS) if (Plan.planned(k, d, (g & 1) > 0, (g & 2) > 0)) s.append(' ').append(k); System.out.println(s); }
  for (int g = 0; g < 4; g++) for (int m = 0; m < 128; m++) for (int k = 0; k < 4; k++) { boolean[] o = new boolean[7]; for (int d = 0; d < 7; d++) o[d] = (m >> d & 1) > 0; System.out.println(Plan.goal(k, (g & 1) > 0, (g & 2) > 0, o)); } } }
J
javac -d "$T" src/com/roadtothedunk/app/Plan.java "$T/Dump.java" 2>/dev/null; java -cp "$T" com.roadtothedunk.app.Dump 2>/dev/null > "$T/java"
node -e '
const s=require("fs").readFileSync("../index.html","utf8"),rules=s.match(/plan-rules.*?\*\/([\s\S]*?)\/\*end/)[1];
const [planned,goalFor]=eval("(()=>{"+s.match(/const PLAN=\{.*?\};/)[0]+rules+"return[planned,goalFor]})()"),K=[["plyo",4],["lift",4],["ball",6],["prac",4]];
const G=g=>[1,3].filter((_,n)=>g&(1<<n));
for(let g=0;g<4;g++)for(let i=0;i<7;i++)console.log([g,i,...K.filter(x=>planned(x[0],i,G(g))).map(x=>x[0])].join(" "));
for(let g=0;g<4;g++)for(let m=0;m<128;m++)for(const[k,t]of K)console.log(goalFor(k,t,G(g),[0,1,2,3,4,5,6].map(d=>m>>d&1)));' > "$T/js"
diff "$T/java" "$T/js" && echo "plan and goals match in $(wc -l < "$T/js") cases"
