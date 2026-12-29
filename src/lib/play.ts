"use client";

import {createContext,useCallback,useContext,useState} from "react";
import {createLocalStore} from "./local-store";
import {GAMES} from "./content";
import {toast} from "sonner";

export const games=GAMES.map(g=>g.slug);
export const cupGames=["race","croc","reaction","target","timing","dice"];
export type Mark={name:string;value:number};
export type Report={game:string;summary:string;marks:Mark[];date:number};
export const historyStore=createLocalStore<Report[]>("lucky-rounds-v1",r=>Array.isArray(r)?r.filter(x=>typeof x?.summary==="string"&&typeof x.game==="string"&&Number.isFinite(x.date)):[],()=>[]);
export const favorites=createLocalStore<string[]>("lucky-favorites",r=>games.filter(g=>Array.isArray(r)&&r.includes(g)),()=>[]);
export const sound=createLocalStore<boolean>("lucky-sound",v=>v===true,()=>false);
let ctx:AudioContext|undefined;
let buffer:Promise<AudioBuffer>|undefined;
const clips={tap:[0,.13],count:[0,.68],win:[.76,2.55],bell:[2.05,.85],roll:[3.78,1.05]};
export function cue(kind:keyof typeof clips){
 if(!sound.get())return;
 try{
 const engine=ctx??=new AudioContext();
 if(engine.state==="suspended")void engine.resume();
 buffer??=fetch((process.env.NEXT_PUBLIC_BASE_PATH||"")+"/arcade.wav").then(r=>r.arrayBuffer()).then(data=>engine.decodeAudioData(data));
 void buffer.then(data=>{
 if(!sound.get())return;
 const source=engine.createBufferSource(),gain=engine.createGain();
 const [offset,length]=clips[kind];
 gain.gain.value=.27;
 gain.gain.setValueAtTime(.27,engine.currentTime+length*.7);
 gain.gain.linearRampToValueAtTime(0,engine.currentTime+length);
 source.buffer=data;source.connect(gain).connect(engine.destination);
 source.onended=()=>{source.disconnect();gain.disconnect();};
 source.start(0,offset,length);
 }).catch(()=>{buffer=undefined;sound.set(false);toast.error("효과음을 불러오지 못했어요.")})
 }catch{sound.set(false);toast.error("이 기기에서 효과음을 사용할 수 없어요.")}
}
export async function copyText(text:string){
 try{await navigator.clipboard.writeText(text);toast.success("결과를 복사했어요.")}
 catch{window.prompt("직접 복사해 주세요.",text)}
}

export type Match={
 players:string[];
 player:string;
 submit:(r:Report)=>void;
 /** Set once this attempt is recorded: the action bar then offers these instead of the game's own buttons. */
 next?:{label:string;go:()=>void;redo:()=>void};
 /** Options of the current event, shared by every participant. */
 options:Record<string,unknown>;
 setOption:(key:string,value:unknown)=>void;
 optionsLocked:boolean;
};
export const MatchContext=createContext<Match|null>(null);
export const useMatch=()=>useContext(MatchContext);
/** A game option: local on the game page, shared and saved with the event in the mini-olympics. */
export function useGameOption<T>(key:string,initial:T):[T,(value:T)=>void]{
 const match=useMatch();
 const [local,setLocal]=useState(initial);
 return match?[(match.options[key] as T|undefined)??initial,value=>match.setOption(key,value)]:[local,setLocal];
}
export function logRound(report:Report){
 historyStore.update(old=>[report,...old].slice(0,60));
}
export function useReport(game:string){
 const match=useMatch();
 return useCallback((summary:string,marks:Mark[]=[])=>{
   const result={game,summary,marks,date:Date.now()};
   if(match)match.submit(result);
   else logRound(result);
   cue(match?"bell":"win");
 },[game,match])
}
export function marksFor(players:string[],values:number[],low=false){
 return players.map((name,i)=>({name,value:values[i]})).sort((a,b)=>low?a.value-b.value:b.value-a.value);
}
export function describe(marks:Mark[],unit:string){
 return marks.map(m=>m.name+" "+Number(m.value.toFixed(2))+unit).join(" · ");
}
