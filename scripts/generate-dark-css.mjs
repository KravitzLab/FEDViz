// FEDViz: rebuild the checked-in dark stylesheet from shared rules and theme overrides.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function scanCSSRules(s){
 const rules=[];let i=0;
 function skipComment(){const end=s.indexOf("*/",i+2);if(end<0)throw Error("Unclosed CSS comment");i=end+2}
 function scanUntil(stops){let quote="",paren=0,brackets=0;while(i<s.length){const c=s[i];if(quote){if(c==="\\")i++;else if(c===quote)quote=""}else if(s.startsWith("/*",i)){skipComment();continue}else if(c==="\\" ){i++}else if(c==="'"||c==='"')quote=c;else if(c==="(")paren++;else if(c===")")paren--;else if(c==="[")brackets++;else if(c==="]")brackets--;else if(!paren&&!brackets&&stops.includes(c))break;i++}}
 function rec(context){
  while(i<s.length){
   while(i<s.length&&(/\s/.test(s[i])||s.startsWith("/*",i))){if(s.startsWith("/*",i))skipComment();else i++}
   if(i===s.length)break;
   if(s[i]==="}"){if(!context.length)throw Error("Unexpected CSS closing brace");i++;return}
   const start=i;scanUntil("{;}");const selector=s.slice(start,i).trim();
   if(s[i]===";"){i++;continue}
   if(s[i]!=="{")throw Error("Unsupported or incomplete CSS rule: "+selector);
   i++;
   if(selector.startsWith("@")&&!/^@(font-face|page|property|counter-style)\b/.test(selector)){rec([...context,selector]);continue}
   scanUntil("{}");
   if(s[i]!=="}")throw Error("Nested declarations not supported: "+selector);
   i++;rules.push({start,end:i,selector,context:JSON.stringify(context)});
  }
  if(context.length)throw Error("Unclosed CSS group");
 }
 rec([]);return rules;
}

function key(r){return JSON.stringify([r.context,r.selector])}

function indexRules(rules){const m=new Map();for(const r of rules){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return m}

function resolveRef(ref,index){const [context,selector,ordinal,count]=ref;const list=index.get(JSON.stringify([JSON.stringify(context),selector]));if(!list||list.length!==count||!list[ordinal])throw Error("Shared CSS rule changed or missing: "+JSON.stringify(ref));return list[ordinal]}

function generateDarkCSS(light,template){
 const index=indexRules(scanCSSRules(light));
 return template.replace(/\/\* @shared ([^\r\n]+?) \*\//g,(_,json)=>{
  const refs=JSON.parse(json),first=resolveRef(refs[0],index),last=resolveRef(refs[1]||refs[0],index);
  if(first.start>last.start)throw Error("Shared CSS range out of order: "+json);
  return light.slice(first.start,last.end);
 });
}
const root=new URL('../',import.meta.url);
const read=name=>readFileSync(new URL(name,root),'utf8');
const light=read('styles.css'),template=read('themes/dark-overrides.css'),output=generateDarkCSS(light,template);
if(process.argv.includes('--check')){
 if(output!==read('dark.css')){console.error('dark.css is stale. Run node scripts/generate-dark-css.mjs and commit the generated output.');process.exitCode=1}
 else console.log('Generated dark.css matches checked-in stylesheet (SHA-256 '+createHash('sha256').update(output).digest('hex')+').');
}else{writeFileSync(new URL('dark.css',root),output);console.log('Regenerated dark.css');}
