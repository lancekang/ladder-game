"use client";

import { useEffect, useEffectEvent, useMemo } from "react";
import { toast } from "sonner";
import { DEFAULT_PLAYERS, MAX_NAME_LENGTH, MAX_PLAYERS, MIN_PLAYERS, STORAGE_KEYS, upgradeName } from "./constants";
import { createLocalStore, useStore } from "./local-store";

export type ActionResult = { ok: boolean; msg: string };

function parseRoster(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_PLAYERS];
  const clean = [...new Set(raw.map((s) => upgradeName(String(s).trim().slice(0, MAX_NAME_LENGTH))).filter(Boolean))].slice(
    0,
    MAX_PLAYERS,
  );
  return clean.length >= MIN_PLAYERS ? clean : [...DEFAULT_PLAYERS];
}

export const masterRoster = createLocalStore<string[]>(STORAGE_KEYS.roster, parseRoster, () => [...DEFAULT_PLAYERS]);

const dayKey = () => new Date().toLocaleDateString("sv-SE");
const attendance = createLocalStore("lucky-today-v1", raw => {
  const data = raw as {day:string; absent:string[]};
  if(!Array.isArray(data?.absent)) throw Error();
  return data;
},()=>({day:"",absent:[] as string[]}));
function present(all:string[], data:ReturnType<typeof attendance.get>){
  const names = data.day===dayKey()?all.filter(n=>!data.absent.includes(n)):all;
  return names.length>=MIN_PLAYERS?names:all;
}
export const rosterStore = {get:()=>present(masterRoster.get(),attendance.get())};
export function useRoster(){
  const all = useStore(masterRoster), day=useStore(attendance);
  return useMemo(()=>present(all,day),[all,day]);
}
export function setPresent(names:string[]){
  if(names.length<MIN_PLAYERS)return;
  attendance.set({day:dayKey(), absent:masterRoster.get().filter(n=>!names.includes(n))});
}
export function useMasterRoster(){return useStore(masterRoster)}
function changeMaster(names:string[],selected:string[]){
  const old=masterRoster.get(), before=attendance.get();
  masterRoster.set(names);
  setPresent(selected.length<MIN_PLAYERS?names:selected);
  toast("공통 명단을 변경했어요.",{action:{label:"실행 취소",onClick:()=>{
    if(masterRoster.get()===names){masterRoster.set(old);attendance.set(before)}
    else toast.error("명단이 다시 변경됐어요.");
  }}});
}
export function deleteMember(name:string){
 const all=masterRoster.get();
 if(all.length>MIN_PLAYERS)changeMaster(all.filter(n=>n!==name),rosterStore.get().filter(n=>n!==name));
}

/**
 * Runs `onChange` when the roster is changed in another tab. Changes made on
 * this page already go through each game's own handlers (RosterBox onChange).
 */
export function useRosterChangedElsewhere(onChange: () => void) {
  const handle = useEffectEvent(onChange);
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.roster || e.key === null) handle();
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, []);
}

export function isDefaultRoster(list: readonly string[]): boolean {
  return list.length === DEFAULT_PLAYERS.length && DEFAULT_PLAYERS.every((n, i) => list[i] === n);
}

export function addRosterMember(rawName: string): ActionResult {
  const name = String(rawName || "").trim().slice(0, MAX_NAME_LENGTH);
  const roster = rosterStore.get();
  if (!name) return { ok: false, msg: `이름을 1~${MAX_NAME_LENGTH}자로 입력해 주세요.` };
  if(masterRoster.get().includes(name)&&!roster.includes(name)){setPresent([...roster,name]);return {ok:true,msg:"오늘의 참가자에 다시 넣었어요."}}
  if (roster.includes(name)) return { ok: false, msg: `'${name}' 님은 이미 참가 중이에요.` };
  if (masterRoster.get().length >= MAX_PLAYERS) return { ok: false, msg: `참가자는 최대 ${MAX_PLAYERS}명까지 추가할 수 있어요.` };
  changeMaster([...masterRoster.get(),name],[...roster,name]);
  return { ok: true, msg: `'${name}' 님을 참가자에 추가했어요!` };
}

export function removeRosterMember(name: string): ActionResult {
  const roster = rosterStore.get();
  if (roster.length <= MIN_PLAYERS) return { ok: false, msg: `참가자는 최소 ${MIN_PLAYERS}명 이상이어야 해요.` };
  setPresent(roster.filter((n) => n !== name));
  return { ok: true, msg: `'${name}' 님을 오늘만 제외했어요.` };
}

export function restoreDefaultRoster(): ActionResult {
  changeMaster([...DEFAULT_PLAYERS],[...DEFAULT_PLAYERS]);
  return { ok: true, msg: `기본 참가자 ${DEFAULT_PLAYERS.length}명(${DEFAULT_PLAYERS.join("·")})으로 복원했어요.` };
}
