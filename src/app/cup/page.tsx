"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Attendance, SoundButton } from "@/components/play-tools";
import { celebrate, flashScreen } from "@/lib/celebrate";
import { RaceGame, PassGame, DiceGame, TargetGame, TimingGame } from "@/components/games/loaders";
import {createLocalStore,useStore} from "@/lib/local-store";
import {contentBySlug} from "@/lib/content";
import {useRoster} from "@/lib/roster";
import {shuffled} from "@/lib/random";
import {copyText,cupGames,MatchContext,logRound,cue,type Mark,type Report} from "@/lib/play";

type Cup={
 players:string[];
 schedule:string[];
 rounds:Mark[][];
 current:Mark[];
 hostFirst:boolean;
 recap:string;
 tie:string[];
 finished:boolean;
};
const cupStore = createLocalStore<Cup | null>(
  "lucky-cup-v1",
  (raw) => {
    if (!raw || typeof raw !== "object") return null;
    const data = raw as Cup;
    return Array.isArray(data.players) &&
      data.players.length >= 2 &&
      data.players.every((p) => typeof p === "string") &&
      Array.isArray(data.schedule) &&
      data.schedule.length >= 2 &&
      data.schedule.every((s) => cupGames.includes(s)) &&
      Array.isArray(data.rounds) &&
      Array.isArray(data.current) &&
      Array.isArray(data.tie)
      ? data
      : null;
  },
  () => null,
);

function points(round:Mark[],name:string){
 const i=round.findIndex(m=>m.name===name);
 return i<0?0:round.length-round.findIndex(m=>m.value===round[i].value);
}
function standings(c:Cup){
 return c.players.map(name=>({name,value:c.rounds.reduce((sum,r)=>sum+points(r,name),0)}))
 .sort((a,b)=>b.value-a.value||c.tie.indexOf(a.name)-c.tie.indexOf(b.name));
}
function result(c:Cup){
 const rows=standings(c);
 return "🏆 미니 올림픽 · "+rows.map((m,i)=>(i+1)+"위 "+m.name+" "+m.value+"점").join(" / ")+" · 호스트 "+rows[c.hostFirst?0:rows.length-1].name;
}
function title(slug:string){
 const g=contentBySlug(slug);
 return g.emoji+" "+g.title;
}
function Contest({slug}:{slug:string}){
 switch(slug){
 case "race":return <RaceGame/>;
 case "croc":case "reaction":return <PassGame game={slug}/>;
 case "timing":return <TimingGame/>;
 case "target":return <TargetGame/>;
 default:return <DiceGame/>;
 }
}

export default function CupPage(){
 const players=useRoster();
 const cup=useStore(cupStore);
 const [schedule,choose]=useState(["race","reaction","dice"]);
 const [first,select]=useState(false);
 const [automatic,auto]=useState(0);
 const ceremonyRef=useRef<HTMLDivElement>(null);
 const ceremonyTimerRef=useRef<number|null>(null);
 useEffect(()=>()=>{if(ceremonyTimerRef.current!==null)window.clearTimeout(ceremonyTimerRef.current);},[]);
 function save(next:Cup|null){
   cupStore.set(next);
   window.scrollTo(0,0);
 }
 function start(){
   const order=automatic?shuffled(cupGames).slice(0,automatic):schedule;
   save({players:shuffled(players),schedule:order,rounds:[],current:[],hostFirst:first,recap:"",tie:[],finished:false});
   cue("count");
 }
 if(!cup)return <div className="ink-box mx-auto max-w-3xl space-y-5 rounded-3xl p-5">
  <h1 className="text-2xl font-black">🏆 미니 올림픽</h1>
  <p>한 기기를 돌려 가며 종목별 승점을 모으세요. 1위는 참가자 수만큼, 다음 순위부터 1점씩 줄어들어요. 공동 순위는 같은 승점을 받아요.</p>
  <Attendance/>
  <div className="play-actions">{[3,5,0].map(n=><button key={n} aria-pressed={automatic===n} onClick={()=>auto(n)}>{n?n+"종목 랜덤":"직접 선택"}</button>)}</div>
  {!automatic&&<div className="play-actions">{cupGames.map(id=><button key={id} aria-pressed={schedule.includes(id)} onClick={()=>choose(schedule.includes(id)?schedule.filter(s=>s!==id):[...schedule,id])}>{schedule.includes(id)?(schedule.indexOf(id)+1)+". ":""}{title(id)}</button>)}</div>}
  <p className="text-sm">종합 동점은 번호 추첨으로 결정해요. 호스트는 결과에만 표시하고 당번표는 변경하지 않아요.</p>
  <div className="play-actions">{[false,true].map(v=><button key={String(v)} aria-pressed={first===v} onClick={()=>select(v)}>{v?"우승자가 호스트":"꼴찌가 호스트"}</button>)}</div>
  <button className="w-full rounded-xl bg-primary p-4 font-bold text-primary-foreground disabled:opacity-50" disabled={!automatic&&schedule.length<2} onClick={start}>
  {!automatic&&schedule.length<2?"2종목 이상 선택하세요":players.length+"명 · "+(automatic||schedule.length)+"종목 시작"}</button>
  <SoundButton/>
 </div>;

 const c=cup;
 const index=c.rounds.length;
 const slug=c.schedule[index];
 const ranking=standings(c);
 const tied=ranking.some((m,i)=>m.value===ranking[i-1]?.value);
 const individual=["timing","dice","target"].includes(slug);
 const player=c.players[c.current.length];
 function submit(report:Report){
   if(cupStore.get()!==c||report.game!==slug||c.recap)return;
   const marks=individual?[...c.current,...report.marks]:report.marks;
   const complete=marks.length===c.players.length;
   if(individual&&complete)marks.sort((a,b)=>b.value-a.value);
   save({...c,current:complete?[]:marks,rounds:complete?[...c.rounds,marks]:c.rounds,recap:report.summary});
 }
 function finish(){
   const next={...c,finished:true,tie:tied?shuffled(c.players):[]};
   save(next);
   logRound({date:Date.now(),game:"cup",marks:standings(next),summary:result(next)});
   cue("win");
   flashScreen("gold");
   if(ceremonyTimerRef.current!==null)window.clearTimeout(ceremonyTimerRef.current);
   ceremonyTimerRef.current=window.setTimeout(()=>{ceremonyTimerRef.current=null;celebrate(ceremonyRef.current,"fireworks");},120);
 }
 return <div className="mx-auto max-w-4xl space-y-4">
   <div className="play-actions"><Link href="/">← 홈 · 자동 저장</Link><SoundButton/>
     <button onClick={()=>{if(c.finished||confirm("이번 대회를 중단하고 처음부터 시작할까요?"))save(null)}}>{c.finished?"새 대회":"대회 중단"}</button></div>
   <h1 className="text-xl font-black">🏆 미니 올림픽 · {c.finished?"최종 결과":c.recap?"경기 결과":(index+1)+"/"+c.schedule.length+" "+title(slug)}</h1>
   {c.recap||c.finished?<div ref={ceremonyRef} className={"ink-box space-y-4 rounded-3xl p-5 "+(c.finished?"ceremony-glow":"")}>
     {c.finished?<div className="score-arrival space-y-4 text-center">
       <div>
         <div className="text-4xl">🏆</div>
         <h2 className="mt-1 text-2xl font-black">{ranking[0].name} 우승!</h2>
         <p className="mt-2 inline-block rounded-full bg-accent px-4 py-1.5 text-sm font-black text-accent-foreground">
           ☕ 오늘의 호스트 당번 · {ranking[c.hostFirst?0:ranking.length-1].name}
         </p>
         {tied&&<p className="mt-2 text-xs text-subtle">동점자끼리는 추첨 번호가 큰 순서로 결정했어요.</p>}
       </div>
       <ol aria-label="최종 시상대" className="mx-auto flex max-w-md items-end justify-center gap-2 pt-2">
         {ranking.slice(0,3).map((m,i)=>{
           const order=i===0?"order-2":i===1?"order-1":"order-3";
           const height=i===0?"h-24 bg-warn-soft border-warn-line":i===1?"h-18 bg-secondary border-primary-line":"h-14 bg-well border-well-line";
           return <li key={m.name} className={"flex min-w-0 flex-1 flex-col items-center gap-1 "+order}>
             <span className="text-2xl" aria-hidden>{["🥇","🥈","🥉"][i]}</span>
             <b className="w-full truncate text-sm font-black">{m.name}</b>
             <div className={"flex w-full flex-col items-center justify-center rounded-t-xl border-2 text-xs font-black "+height}>
               <span>{i+1}위</span>
               <span className="tabular-nums">{m.value}점</span>
             </div>
           </li>
         })}
       </ol>
     </div>:<p className="font-bold">{c.recap}</p>}
     <h2 className="font-bold">종합 순위 · {index}종목 완료</h2>
     {ranking.map((m,i)=><div key={m.name} className="flex justify-between gap-2 rounded-xl bg-well p-3">
       <b>{c.finished?(["🥇","🥈","🥉"][i]??i+1+"위"):ranking.findIndex(x=>x.value===m.value)+1+"위"} {m.name}</b>
       <span>{c.tie.length>0&&"추첨 "+(c.tie.length-c.tie.indexOf(m.name))+" · "}{m.value}점</span>
     </div>)}
     <div className="play-actions">{c.finished?<button onClick={()=>copyText(result(c))}>결과 복사</button>:slug?<button aria-pressed onClick={()=>save({...c,recap:""})}>다음 · {individual?player+" 님 ":""}{title(slug)} →</button>:<button aria-pressed onClick={finish}>{tied?"동점자 번호 추첨 및 시상":"최종 시상식"}</button>}</div>
   </div>:<>
     {individual&&<p className="rounded-xl bg-accent p-3 text-center font-bold text-accent-foreground">{player} 님 차례 · {c.current.length+1}/{c.players.length}</p>}
     <MatchContext.Provider value={{player,players:c.players,submit}}>
       <div className="game-shell" data-game={slug}><Contest slug={slug}/></div>
     </MatchContext.Provider>
   </>}
   <details className="play-details"><summary>종목별 승점</summary>
    {c.schedule.map((id,i)=><p key={`${id}-${i}`}>{i+1} ROUND · {title(id)} · {c.rounds[i]?.map(m=>m.name+" +"+points(c.rounds[i],m.name)).join(" / ")??(i===index?"진행 중":"대기")}</p>)}
   </details>
   <p className="text-xs text-subtle">완료한 도전부터 저장됩니다. 진행 중에 나가면 현재 도전은 다시 시작해요. 대회 기록은 개인·팀 랭킹에 포함되지 않아요.</p>
 </div>
}
