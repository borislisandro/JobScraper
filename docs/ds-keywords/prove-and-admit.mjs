// Keyword searches for the data-science profile: ITJobs.pt full-text searches, Landing.jobs skill pages,
// LinkedIn's public job search and Jobicy's remote data-science feed, so jobs that ask for Python, Java, SQL, Excel, MLOps and the rest are
// read even when the employer is not in the catalog. Proves every entry with the real worker (one host at a
// time, so pacing is the app's own), writes docs/company-proofs/ds-kw-<id>.json, then admits passing proofs
// through scripts/admit-company.mjs into the data-science profile. Idempotent: admitted entries are skipped.
//   node docs/ds-keywords/prove-and-admit.mjs [--prove-only] [--only <id>]
import {readFile,writeFile}from "node:fs/promises";
import {existsSync}from "node:fs";
import {spawnSync}from "node:child_process";
import {proveSource}from "../../scripts/worker-proof.mjs";
const root=new URL("../../",import.meta.url),args=process.argv.slice(2),only=args.includes("--only")?args[args.indexOf("--only")+1]:null;
const read=async path=>JSON.parse(await readFile(new URL(path,root),"utf8"));

const itjobsConfig={itemSelector:"ul.listing > li",titleSelector:"a.title",urlSelector:"a.title",companySelector:".list-name a",locationSelector:".list-details",nextSelector:"ul.pagination li.last a",maxPages:50,expectedHost:"www.itjobs.pt",detailSelector:".content-block"};
const landingConfig={itemSelector:"article.lj-jobcard-static",titleSelector:".lj-jobcard-static__link",urlSelector:".lj-jobcard-static__link",companySelector:".lj-jobcard-static__company",locationSelector:".lj-jobcard-static__location",maxPages:1,expectedHost:"landing.jobs",detailSelector:"#job-summary-content"};
const jobicyConfig={itemsPath:"jobs",expectedHost:"jobicy.com",fieldMap:{title:"jobTitle",url:"url",externalId:"id",postedAt:"pubDate",company:"companyName",location:"jobGeo",description:"jobDescription"}};
const board=["job-board","portugal-board","data-ai-pt"];
// ITJobs.pt searches title, description and tags, so "sql" finds every vacancy that asks for SQL.
const itjobs=[["Python","python"],["Java","java"],["SQL","sql"],["Excel","excel"],["DevOps","devops"],["MLOps","mlops"],["Machine Learning","machine learning"],["Data Science","data science"],["Data Scientist","data scientist"],["Data Engineer","data engineer"],["Data Analyst","data analyst"],["AI Engineer","ai engineer"],["Business Intelligence","business intelligence"],["Power BI","power bi"],["Big Data","big data"],["Spark","spark"],["Databricks","databricks"]];
// Landing.jobs only has skill pages for some slugs; data-engineer and data-analyst fall back to the whole board.
const landing=[["Python","python"],["Java","java"],["SQL","sql"],["DevOps","devops"],["MLOps","mlops"]];
// LinkedIn's public (logged-out) job search: Portugal, posted in the last 30 days, ten cards a request.
// It pages by offset, stamps tracking on every link, and throttles bursts, hence pageStep, stripUrlQuery
// and one request every 3 seconds. Never give these sources a captured LinkedIn session.
const linkedinConfig={itemSelector:"li",titleSelector:".base-search-card__title",urlSelector:"a.base-card__full-link",companySelector:".base-search-card__subtitle",locationSelector:".job-search-card__location",pageParam:"start",pageStep:10,stripUrlQuery:true,requestDelayMs:3000,maxPages:100,expectedHost:"www.linkedin.com",detailSelector:".show-more-less-html__markup"};
// Excel passes 1,000 results (LinkedIn's ceiling) over 30 days, so it reads the last 7 days.
const linkedin=[["Data Scientist","data scientist"],["Machine Learning Engineer","machine learning engineer"],["AI Engineer","AI engineer"],["MLOps","MLOps"],["Data Engineer","data engineer"],["Data Analyst","data analyst"],["Python","python"],["Java","java"],["SQL","SQL"],["Excel","excel","r604800"],["DevOps","devops"],["Business Intelligence","business intelligence"]];
export const manifest=[
 ...itjobs.map(([label,query])=>({id:`itjobs-${query.replace(/\s+/g,"-")}`,name:`ITJobs.pt - ${label}`,adapterId:"static-css",baseUrl:`https://www.itjobs.pt/emprego?q=${encodeURIComponent(query)}`,config:itjobsConfig,country:"PT",tags:board})),
 ...landing.map(([label,slug])=>({id:`landingjobs-${slug}`,name:`Landing.jobs - ${label}`,adapterId:"static-css",baseUrl:`https://landing.jobs/jobs/in/portugal/for/${slug}`,config:landingConfig,country:"PT",tags:board})),
 ...linkedin.map(([label,keywords,window="r2592000"])=>({id:`linkedin-${keywords.toLowerCase().replace(/\s+/g,"-")}`,name:`LinkedIn - ${label} (Portugal)`,adapterId:"static-css",baseUrl:`https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=Portugal&geoId=100364837&f_TPR=${window}&start=0`,config:linkedinConfig,country:"PT",tags:["job-board","linkedin","data-ai-pt"]})),
 {id:"jobicy-data-science-europe",name:"Jobicy - Data science (remote, Europe)",adapterId:"json",baseUrl:"https://jobicy.com/api/v2/remote-jobs?count=100&geo=europe&industry=data-science",config:jobicyConfig,country:"PT",tags:["job-board","remote","data-ai-pt"]},
];

const catalog=await read("sidecar/company-catalog.json"),prefix="00000000-0000-4000-8000-";
let nextId=Math.max(...catalog.companies.map(company=>Number.parseInt(company.id.slice(prefix.length),16)||0))+1;
const pending=manifest.filter(entry=>(!only||entry.id===only)&&!catalog.companies.some(company=>company.name===entry.name));
// One worker per host at a time; the three hosts run side by side.
const byHost=Object.values(Object.groupBy(pending.map(entry=>({...entry,catalogId:prefix+(nextId++).toString(16).padStart(12,"0")})),entry=>new URL(entry.baseUrl).host));
await Promise.all(byHost.map(async entries=>{for(const entry of entries){
 const proofPath=`docs/company-proofs/ds-kw-${entry.id}.json`;
 if(existsSync(new URL(proofPath,root))&&(await read(proofPath)).ok){console.log(`have  ${entry.name}`);continue}
 const source={id:entry.catalogId,name:entry.name,baseUrl:entry.baseUrl,adapterId:entry.adapterId,kind:"active",robotsOverride:true,allowPrivateNetwork:false,configJson:entry.config};
 const proof=await proveSource(source,{full:true});
 await writeFile(new URL(proofPath,root),JSON.stringify(proof,null,1)+"\n");
 console.log(`${proof.ok?"pass":"FAIL"}  ${entry.name}: ${proof.listing.jobs} jobs${proof.errors.length?" — "+proof.errors.join("; "):""}`);
}}));
if(args.includes("--prove-only"))process.exit(0);

for(const entry of manifest.filter(entry=>!only||entry.id===only)){
 const proofPath=`docs/company-proofs/ds-kw-${entry.id}.json`;
 if(!existsSync(new URL(proofPath,root)))continue;
 const proof=await read(proofPath);if(!proof.ok)continue;
 if((await read("sidecar/company-catalog.json")).companies.some(company=>company.name===entry.name))continue;
 const tracker=await read("docs/company-support-tracker.json"),trackerId=`ds-kw-${entry.id}`;
 if(!tracker.companies.some(row=>row.id===trackerId)){
  tracker.companies.push({sequence:tracker.companies.length+1,id:trackerId,name:entry.name,category:"Data and AI keyword searches",priority:"P1",status:"queued",
   officialCareersUrl:entry.baseUrl,adapterId:null,catalogId:null,lastAttemptAt:null,evidence:[],notes:"",nextAction:"Admit from the passing full proof.",batch:"ds-keywords",inScope:true});
  await writeFile(new URL("docs/company-support-tracker.json",root),JSON.stringify(tracker,null,2)+"\n")}
 const result=spawnSync(process.execPath,["scripts/admit-company.mjs",trackerId,proofPath,"--country",entry.country,"--tags",entry.tags.join(","),"--careers",entry.baseUrl,"--profiles","data-science",
  "--notes",`Keyword search for the data-science profile; ${proof.listing.jobs} rows at proof time.`],{cwd:root.pathname,encoding:"utf8"});
 console.log(result.status===0?`admit ${result.stdout.trim()}`:`FAIL  ${entry.name}: ${result.stderr.trim().split("\n").pop()}`);
}
