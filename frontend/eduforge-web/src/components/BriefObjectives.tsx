"use client";
import {useEffect,useRef,useState} from "react";
import {request} from "../lib/api";
import {confirmAction} from "../lib/ui-dialog";
import Icon from "./Icon";
import type {SourceSelection} from "./SourcePicker";
export type MaterialBrief={subject:string;topic:string;requirements:string;level:string;language:string};
export default function BriefObjectives({brief,sources,goals,onChange,confirmed,onConfirm,disabled,onBusyChange}:{brief:MaterialBrief;sources:SourceSelection[];goals:string[];onChange:(goals:string[])=>void;confirmed:boolean;onConfirm:()=>void;disabled:boolean;onBusyChange:(busy:boolean)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const current=useRef("");current.current=JSON.stringify({brief,sources});
 useEffect(()=>{onBusyChange(busy);return()=>onBusyChange(false);},[busy,onBusyChange]);
 async function suggest(){
  if(!brief.topic.trim()||!brief.subject.trim()){setError("Сначала укажите тему и предмет.");return;}
  if(goals.length&&!await confirmAction("Заменить текущий список целей предложениями AI?",{title:"Предложить новые цели?",label:"Предложить"}))return;
  const snapshot=current.current;setBusy(true);setError("");
  try{const result=await request<{objectives:string[]}>("/api/ai/material/objectives",{method:"POST",body:JSON.stringify({material:brief,sources})});if(snapshot!==current.current){setError("Вводные изменились во время запроса. Повторите предложение целей.");return;}onChange(result.objectives);}
  catch(e){setError(e instanceof Error?e.message:"Не удалось предложить цели. Их можно добавить вручную.");}finally{setBusy(false);}
 }
 const valid=goals.length>0&&goals.every(x=>x.trim())&&new Set(goals.map(x=>x.trim().toLocaleLowerCase())).size===goals.length;
 return <section className="learning-panel" aria-label="Цели будущего материала">
  <h3>Учебные цели</h3><p className="hint">Что студент должен уметь после урока? Добавьте цели вручную или предложите их с AI. До подтверждения текст можно редактировать прямо в полях.</p>
  {busy&&<p role="status">AI предлагает цели будущего урока…</p>}{error&&<p role="alert" className="alert">{error}</p>}
  {goals.map((goal,i)=><div className="objective-row" key={i}><label>Цель {i+1}<input maxLength={500} disabled={disabled||busy} readOnly={confirmed} autoFocus={!goal.trim()&&i===goals.length-1} value={goal} onChange={e=>onChange(goals.map((text,n)=>n===i?e.target.value:text))}/></label><button type="button" title="Удалить цель" aria-label={`Удалить цель ${i+1}`} disabled={disabled||busy||confirmed} onClick={()=>onChange(goals.filter((_,n)=>n!==i))}><Icon name="close" size={18}/></button></div>)}
  <p className={confirmed?"notice":"hint"} role="status">{confirmed?"Цели подтверждены. Можно генерировать материал.":"Проверьте список и подтвердите цели. Изменение вводных потребует повторного подтверждения."}</p>
  <div className="brief-goals-actions"><div className="brief-goals-add"><button type="button" className="brief-goals-plus" aria-label="Добавить учебную цель" title="Добавить учебную цель" disabled={disabled||busy||confirmed||goals.length>=30} onClick={()=>onChange([...goals,""])}><Icon name="plus"/></button><button type="button" disabled={disabled||busy||confirmed} onClick={suggest}>{busy?"Предлагаем цели…":"Предложить учебные цели"}</button></div>{confirmed?<button type="button" disabled={disabled||busy} onClick={()=>onChange([...goals])}>Изменить цели</button>:<button type="button" className="primary" disabled={disabled||busy||!valid} onClick={onConfirm}>Подтвердить цели</button>}</div>
 </section>;
}
