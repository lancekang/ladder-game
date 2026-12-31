"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeMenu } from "@/components/theme-menu";
import { useEffect, useRef, useState } from "react";
import { Attendance, SoundButton } from "@/components/play-tools";
import { ActionBar, HandoffLock, ACTION_GUARD_MS } from "@/components/game-layout";
import { askConfirm } from "@/components/confirm-dialog";
import { LiveBoard } from "@/components/live-board";
import { celebrate, flashScreen } from "@/lib/celebrate";
import { RaceGame, PassGame, DiceGame, TargetGame, TimingGame } from "@/components/games/loaders";
import {createLocalStore,useStore} from "@/lib/local-store";
import {contentBySlug} from "@/lib/content";
import {useRoster} from "@/lib/roster";
import {shuffled} from "@/lib/random";
import {copyText,cupGames,describe,MatchContext,logRound,cue,type Mark,type Report} from "@/lib/play";

type Cup={
 players:string[];
 schedule:string[];
 rounds:Mark[][];
 current:Mark[];
 hostFirst:boolean;
 recap:string;
 tie:string[];
 finished:boolean;
 /** Options of the event in progress. */
 options?:Record<string,unknown>;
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
      // Older versions wrote a recap after every individual turn.
      ? { ...data, recap: data.current.length ? "" : data.recap ?? "" }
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
 const pickLabel=c.hostFirst?"최종 MVP ":"커피·벌칙 당첨 ";
 return "🏆 미니 올림픽 · "+rows.map((m,i)=>(i+1)+"위 "+m.name+" "+m.value+"점").join(" / ")+" · "+pickLabel+rows[c.hostFirst?0:rows.length-1].name;
}
function title(slug:string){
 const g=contentBySlug(slug);
 return g.emoji+" "+g.title;
}

function RoundResults({cup}: {cup: Cup}) {
 const round = cup.rounds.at(-1)!;
 const game = cup.schedule[cup.rounds.length - 1];
 const unit = game === "race" ? "초" : game === "reaction" ? "ms" : "점";
 const winners = round.filter(m => m.value === round[0].value);
 return <section className="space-y-2">
   <h2 className="score-arrival rounded-2xl bg-accent p-4 text-center text-xl font-black text-accent-foreground">
     🏅 {winners.map(m => m.name).join(" · ")} {winners.length > 1 ? "공동 " : ""}1위
   </h2>
   {game === "race" && <p className="text-center text-sm font-bold">{cup.recap.split(" · ")[0]}</p>}
   <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-2 px-1 text-sm tabular-nums sm:gap-x-8">
     <b>종목 순위</b><b className="text-right">기록</b><b>획득 승점</b>
     {round.map(m => {
       const earned = points(round, m.name);
       const rank = round.length - earned + 1;
       return <div key={m.name} className="col-span-full grid grid-cols-subgrid items-center border-t border-border pt-2">
         <b>{rank}위　{m.name}</b>
         <span className="text-right font-semibold">{m.value.toLocaleString("ko-KR", {maximumFractionDigits: 3})}{unit}</span>
         <strong className="rounded-sm bg-secondary py-1 text-center text-secondary-foreground">+{earned}</strong>
       </div>;
     })}
   </div>
 </section>;
}

function Standings({cup, rows, movement = false}: {cup: Cup; rows: Mark[]; movement?: boolean}) {
 const previous = movement && cup.rounds.length > 1
   ? standings({...cup, rounds: cup.rounds.slice(0, -1)}) : [];
 return <ol className="space-y-1.5 text-sm tabular-nums" aria-label="종합 순위">
   {rows.map((m,i) => {
     const rank = cup.finished ? i+1 : rows.findIndex(x => x.value === m.value)+1;
     const old = previous.find(x => x.name === m.name);
     const delta = old ? previous.findIndex(x => x.value === old.value)+1-rank : 0;
     return <li key={m.name} className="flex items-center gap-2 rounded-lg bg-well px-3 py-2">
       <b className="flex-1">{cup.finished && i<3 ? ["🥇","🥈","🥉"][i] : rank+"위"}　{m.name}</b>
       {old && (
         <span className="font-bold text-subtle">
           <span aria-hidden="true">{delta ? (delta>0?"▲":"▼")+Math.abs(delta) : "–"}</span>
           <span className="sr-only">{delta ? Math.abs(delta)+"계단 "+(delta>0?"상승":"하락") : "변동 없음"}</span>
         </span>
       )}
       {cup.tie.length>0 && <span className="text-xs text-subtle">추첨 {cup.tie.length-cup.tie.indexOf(m.name)}</span>}
       <strong className="min-w-10 text-right text-base">{m.value}점</strong>
     </li>;
   })}
 </ol>;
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

const DEFAULT_SCHEDULE=["race","reaction","dice"];
const INDIVIDUAL=["timing","dice","target"];

function CupHeader({onEnd}: {onEnd?: () => void}) {
 return <div className="flex min-h-11 items-center gap-1.5">
   <Link href="/" prefetch={false} className="grid size-11 place-items-center rounded-lg border border-control bg-card md:hidden" aria-label="홈으로"><ArrowLeft size={20}/></Link>
   <h1 className="mr-auto text-base font-black md:text-2xl">🏆 미니 올림픽</h1>
   <div className="contents md:hidden"><ThemeMenu compact/></div>
   <SoundButton compact/>
   {onEnd && <button className="min-h-11 rounded-lg border border-control bg-field px-3 text-xs font-bold" onClick={onEnd}>대회 중단</button>}
 </div>
}

function moveTo(element: HTMLElement | null) {
 element?.focus({preventScroll:true});
 element?.scrollIntoView({block:"start"});
}

export default function CupPage(){
 const players=useRoster();
 const cup=useStore(cupStore);
 const [schedule,choose]=useState(DEFAULT_SCHEDULE);
 const [first,select]=useState(false);
 const [automatic,auto]=useState(0);
 /** The cup as it was before the attempt whose result is still on screen. */
 const [shown,show]=useState<Cup|null>(null);
 const [attempt,retry]=useState(0);
 const [handoff, setHandoff] = useState(false);
 useEffect(() => {
   if (!handoff) return;
   const timer = window.setTimeout(() => setHandoff(false), ACTION_GUARD_MS);
   return () => window.clearTimeout(timer);
 }, [handoff]);
 const turnRef=useRef<HTMLDivElement>(null);
 const boardRef=useRef<HTMLDivElement>(null);
 const ceremonyRef=useRef<HTMLDivElement>(null);
 const ceremonyTimerRef=useRef<number|null>(null);
 useEffect(()=>()=>{if(ceremonyTimerRef.current!==null)window.clearTimeout(ceremonyTimerRef.current);},[]);
 function save(next:Cup|null){
   setHandoff(true);
   cupStore.set(next);
   window.scrollTo(0,0);
 }
 function start(){
   show(null);
   const order=automatic?shuffled(cupGames).slice(0,automatic):schedule;
   save({players:shuffled(players),schedule:order,rounds:[],current:[],hostFirst:first,recap:"",tie:[],finished:false});
   cue("count");
 }
 if(!cup)return <HandoffLock value={handoff}><div className="cup-page space-y-3">
  <CupHeader/>
  <Attendance/>
  <div className="ink-box space-y-4 rounded-2xl p-4">
   <section className="space-y-2">
    <h2 className="font-black">경기 종목</h2>
    <div className="play-actions cup-choice">{[0,3,5].map(n=><button key={n} aria-pressed={automatic===n} onClick={()=>auto(n)}>{n?n+"종목 랜덤":"직접 선택"}</button>)}</div>
    {!automatic&&<>
     <p className="text-xs text-subtle">두 종목 이상 고르세요. 선택한 순서대로 진행해요.</p>
     <div className="play-actions cup-events">{cupGames.map(id=><button key={id} aria-pressed={schedule.includes(id)} onClick={()=>choose(schedule.includes(id)?schedule.filter(s=>s!==id):[...schedule,id])}>{schedule.includes(id)?(schedule.indexOf(id)+1)+". ":""}{title(id)}</button>)}</div>
    </>}
   </section>
   <section className="space-y-2">
    <h2 className="font-black">오늘의 당첨자 선정</h2>
    <div className="play-actions cup-choice">{[false,true].map(v=><button key={String(v)} aria-pressed={first===v} onClick={()=>select(v)}>{v?"종합 1위 (MVP)":"종합 꼴찌 (커피·벌칙)"}</button>)}</div>
    <p className="text-xs text-subtle">종합 동점은 추첨 번호로 순위를 가려요.</p>
   </section>
  </div>
  <details className="play-details"><summary>승점 계산 방법</summary>
   <p>1위는 참가자 수만큼 승점을 받아요. 순위가 한 단계 내려갈 때마다 1점씩 줄고 공동 순위는 같은 승점을 받아요.</p>
  </details>
  <ActionBar lockKey="setup"
   left={{label:"↺ 옵션 초기화",onClick:()=>{choose(DEFAULT_SCHEDULE);auto(0);select(false)}}}
   main={{label:!automatic&&schedule.length<2?"2종목 이상 선택하세요":players.length+"명 · "+(automatic||schedule.length)+"종목 시작",disabled:!automatic&&schedule.length<2,onClick:start}}/>
 </div></HandoffLock>;

 const c=cup;
 // While a result is on screen the game stays mounted, so the event shown is still the previous one.
 const view=shown??c;
 const index=view.rounds.length;
 const slug=view.schedule[index];
 const ranking=standings(c);
 const tied=ranking.some((m,i)=>m.value===ranking[i-1]?.value);
 const individual=INDIVIDUAL.includes(slug);
 const player=view.players[view.current.length];
 const ranked=!shown&&(c.recap!==""||c.finished);
 const eventMarks=shown&&c.rounds.length>index?c.rounds[index]:c.current;
 const leader = Math.max(0, ...eventMarks.map(m => m.value));
 const last = shown && eventMarks.find(m => m.name === player);
 const place = last && 1 + eventMarks.filter(m => m.value > last.value).length;
 const shared = last && eventMarks.filter(m => m.value === last.value).length > 1;
 function returnToGame(){
   if(window.matchMedia("(max-width: 1023px)").matches) moveTo(turnRef.current);
 }
 function submit(report:Report){
   if(shown||cupStore.get()!==c||report.game!==slug||c.recap)return;
   const marks=individual?[...c.current,...report.marks]:report.marks;
   const complete=marks.length===c.players.length;
   if(individual&&complete)marks.sort((a,b)=>b.value-a.value);
   show(c);
   cupStore.set({...c,current:complete?[]:marks,rounds:complete?[...c.rounds,marks]:c.rounds,
    recap:complete?(individual?describe(marks,"점"):report.summary):"",options:complete?{}:c.options});
 }
 const next=shown?{
   label:c.recap?"종목 순위 보기 →":"다음: "+c.players[c.current.length]+" 님 →",
   go:()=>{setHandoff(true);show(null);if(c.recap)window.scrollTo(0,0);else returnToGame()},
   redo:async()=>{
     const ok=await askConfirm({
       title:individual?"방금 기록을 지울까요?":"이 종목을 다시 할까요?",
       description:individual?`${player} 님의 방금 기록을 지우고 다시 도전합니다.`:"이 종목의 기록을 지우고 모든 참가자가 다시 진행합니다.",
       confirmLabel:"다시 도전",
       cancelLabel:"취소",
     });
     if(!ok)return;
     setHandoff(true);cupStore.set(shown);show(null);retry(n=>n+1);returnToGame();
   },
 }:undefined;
 const setOption=(key:string,value:unknown)=>cupStore.update(old=>old&&{...old,options:{...old.options,[key]:value}});
 function finish(){
   const next={...c,finished:true,tie:tied?shuffled(c.players):[]};
   save(next);
   logRound({date:Date.now(),game:"cup",marks:standings(next),summary:result(next)});
   cue("win");
   flashScreen("gold");
   if(ceremonyTimerRef.current!==null)window.clearTimeout(ceremonyTimerRef.current);
   ceremonyTimerRef.current=window.setTimeout(()=>{ceremonyTimerRef.current=null;celebrate(ceremonyRef.current,"fireworks");},120);
 }
 return <HandoffLock value={handoff}><div className="cup-page space-y-3 [overflow-wrap:anywhere]">
   <CupHeader onEnd={c.finished ? undefined : async ()=>{
     const ok=await askConfirm({
       title:"대회를 중단할까요?",
       description:"저장된 미니 올림픽 기록이 모두 지워지고 처음으로 돌아갑니다.",
       confirmLabel:"대회 중단",
       cancelLabel:"계속하기",
     });
     if(ok){show(null);save(null);}
   }}/>
   <div className="flex items-center justify-between gap-3">
     <h2 className="text-lg font-black sm:text-xl">{c.finished?"최종 결과":ranked?title(c.schedule[index-1])+" 결과":title(slug)}</h2>
     <span className="shrink-0 rounded-sm bg-secondary px-3 py-1 text-sm font-bold text-secondary-foreground">{ranked?index:index+1} / {c.schedule.length} 종목</span>
   </div>
   <div className="flex gap-1" aria-hidden>{c.schedule.map((game,i)=><span key={game+i} className={"h-1 flex-1 rounded-full "+(i<index || (!ranked&&i===index)?"bg-primary":"bg-foreground/15")}/>)}</div>
   {ranked?<div ref={ceremonyRef} className={"ink-box grid gap-x-8 gap-y-5 rounded-2xl p-4 md:grid-cols-2 md:p-6 "+(c.finished?"ceremony-glow":"")}>
     {c.finished?<div
       className="score-arrival space-y-4 rounded-2xl border-2 border-(--arena-line) p-4 text-center text-(--arena-ink) md:p-5"
       style={{
         background:
           "radial-gradient(ellipse at 50% 20%, color-mix(in srgb, var(--arena-gold) 30%, transparent), transparent 62%), linear-gradient(155deg, var(--arena-top), var(--arena))",
         boxShadow:
           "inset 0 0 0 3px var(--arena-well), inset 0 0 0 4px color-mix(in srgb, var(--arena-muted) 18%, transparent), inset 0 8px 24px #0006",
       }}
     >
       <div>
         <div className="text-4xl" aria-hidden>🏆</div>
         <h2 className="mt-1 text-2xl font-black text-(--arena-ink)">{ranking[0].name} 우승!</h2>
         <p
           className="mt-2 inline-block rounded-lg px-4 py-1.5 text-sm font-black text-(--arena-gold-ink)"
           style={{
             background: "linear-gradient(color-mix(in srgb, var(--arena-gold) 74%, #fff), var(--arena-gold))",
           }}
         >
           {c.hostFirst ? "👑 오늘의 최종 MVP" : "☕ 오늘의 커피·벌칙 당첨"} · {ranking[c.hostFirst?0:ranking.length-1].name}
         </p>
         {tied&&<p className="mt-2 text-xs text-(--arena-muted)">동점자끼리는 추첨 번호가 큰 순서로 결정했어요.</p>}
       </div>
       <ol aria-label="최종 시상대" className="mx-auto flex max-w-md items-end justify-center gap-2 pt-2">
         {ranking.slice(0,3).map((m,i)=>{
           const order=i===0?"order-2":i===1?"order-1":"order-3";
           const style=i===0
             ? {
                 height: "6.25rem",
                 background: "linear-gradient(180deg, color-mix(in srgb, var(--arena-gold) 78%, #fff), var(--arena-gold) 30%, color-mix(in srgb, var(--arena-gold-ink) 75%, var(--arena-gold)))",
                 color: "var(--arena-gold-ink)",
                 borderColor: "color-mix(in srgb, var(--arena-gold) 85%, #fff)",
               }
             : i===1
               ? {
                   height: "4.75rem",
                   background: "linear-gradient(180deg, var(--arena-muted), color-mix(in srgb, var(--arena-top) 70%, var(--arena-muted)))",
                   color: "var(--arena-well)",
                   borderColor: "color-mix(in srgb, var(--arena-muted) 80%, #fff)",
                 }
               : {
                   height: "3.75rem",
                   background: "linear-gradient(180deg, color-mix(in srgb, var(--arena-gold) 45%, #d99366), #7d3c22)",
                   color: "#fff7ee",
                   borderColor: "color-mix(in srgb, #ffd0b0 70%, transparent)",
                 };
           return <li key={m.name} className={"flex min-w-0 flex-1 flex-col items-center gap-1 "+order}>
             <span className="text-2xl" aria-hidden>{["🥇","🥈","🥉"][i]}</span>
             <b className="w-full truncate text-sm font-black text-(--arena-ink)">{m.name}</b>
             <div
               className="flex w-full flex-col items-center justify-center rounded-t-lg border text-xs font-black shadow-[0_6px_14px_#0005]"
               style={style}
             >
               <span>{i+1}위</span>
               <span className="tabular-nums">{m.value}점</span>
             </div>
           </li>
         })}
       </ol>
     </div>:<RoundResults cup={c}/>}
     <section className="space-y-3 border-border max-md:border-t max-md:pt-4">
       <h2 className="text-lg font-black">🏆 종합 순위 · {index}종목 완료</h2>
       <Standings cup={c} rows={ranking} movement={!c.finished}/>
     </section>
     {c.finished
      ?<ActionBar lockKey="finished" left={{label:"결과 복사",onClick:()=>copyText(result(c))}} main={{label:"🏆 새 대회",onClick:()=>save(null)}}/>
      :<ActionBar lockKey={"ranking"+index} left={{label:"순위 복사",onClick:()=>copyText("🏆 "+index+"종목까지 · "+ranking.map(m=>ranking.findIndex(x=>x.value===m.value)+1+"위 "+m.name+" "+m.value+"점").join(" / "))}} main={slug?{label:"다음 종목: "+title(slug)+" →",onClick:()=>save({...c,recap:""})}:{label:tied?"동점자 번호 추첨 및 시상":"최종 시상식",onClick:finish}}/>}
   </div>:<>
     {individual&&<div ref={turnRef} tabIndex={-1} aria-label="현재 차례" className="flex scroll-mt-2 items-center justify-between gap-1 rounded-lg bg-accent px-3 py-2 text-center font-bold text-accent-foreground">
       <p role="status" className="flex-1 text-sm sm:text-base">{player} 님 {shown?"완료":"차례"} · {view.current.length+1}/{c.players.length}
         {eventMarks.length>0 && <span className="block text-xs lg:hidden">{place ? "이번 기록 "+(shared?"공동 ":"")+place+"위 · " : ""}선두 {leader.toLocaleString()}점</span>}
       </p>
       <button type="button" className="min-h-11 shrink-0 rounded-lg border border-current px-3 text-xs lg:hidden"
         onClick={()=>moveTo(boardRef.current)}>순위 보기 ↓</button>
     </div>}
     <div className={individual?"grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]":""}>
     <MatchContext.Provider value={{player,players:c.players,submit,next,options:view.options??{},setOption,optionsLocked:Boolean(shown)||c.current.length>0}}>
       <div className="game-shell min-w-0" data-game={slug}><Contest key={index+"-"+view.current.length+"-"+attempt} slug={slug}/></div>
     </MatchContext.Provider>
     {individual&&<div ref={boardRef} tabIndex={-1} role="region" aria-label="이번 종목 기록" className="grid min-w-0 scroll-mt-3"><LiveBoard players={c.players} marks={eventMarks} unit="점"
       active={shown?undefined:player} latest={shown?player:undefined}/>
       <button type="button" className="mt-2 min-h-11 w-full rounded-lg border border-control bg-field text-sm font-bold lg:hidden" onClick={returnToGame}>게임판으로 ↑</button>
     </div>}
     </div>
     {view.rounds.length>0&&<details className="play-details">
       <summary>🏆 종합 순위 · {view.rounds.length}종목 완료</summary>
       <div className="mt-2"><Standings cup={view} rows={standings(view)}/></div>
     </details>}
   </>}
   <details className="play-details"><summary>종목별 승점</summary>
    {c.schedule.map((id,i)=><p key={`${id}-${i}`}>{i+1}번째 · {title(id)} · {c.rounds[i]?.map(m=>m.name+" +"+points(c.rounds[i],m.name)).join(" / ")??(i===index&&!ranked?"진행 중":"대기")}</p>)}
   </details>
   <p className="text-xs text-subtle">도전을 마칠 때마다 자동으로 저장됩니다. 진행 중에 나가면 현재 도전은 다시 시작해요. 대회 기록은 개인·팀 랭킹에 포함되지 않아요.</p>
 </div></HandoffLock>;
}
