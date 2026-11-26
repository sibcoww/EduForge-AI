"use client";
import {useEffect,useRef,useState} from "react";
import {request} from "../lib/api";
import type {LearningContext} from "../lib/learning";
export default function MaterialObjectivesSummary({materialId,onLoaded}:{materialId:string;onLoaded:(source:LearningContext|null)=>void}){
 const [source,setSource]=useState<LearningContext|null>(null),[error,setError]=useState("");const sequence=useRef(0);
 useEffect(()=>{let disposed=false;onLoaded(null);setSource(null);setError("");const load=async()=>{const current=++sequence.current;try{const value=await request<LearningContext>(`/api/materials/${materialId}/learning`);if(disposed||current!==sequence.current)return;setSource(value);onLoaded(value);setError("");}catch(e){if(!disposed&&current===sequence.current)setError(e instanceof Error?e.message:"Не удалось загрузить цели.");}};void load();window.addEventListener("focus",load);return()=>{disposed=true;window.removeEventListener("focus",load);};},[materialId,onLoaded]);
 return <section className="learning-panel">{error&&<p className="alert" role="alert">{error}</p>}<details><summary>Используются цели материала — {source?.objectives.length??0}</summary>{source?<ol>{source.objectives.map(o=><li key={o.id}>{o.text}</li>)}</ol>:!error&&<p role="status">Загружаем цели…</p>}<a href={`/materials/${materialId}`} target="_blank" rel="noopener noreferrer">Настроить цели в материале →</a></details>{source&&(source.planNeedsReview||!source.objectives.length)&&<p className="learning-warning">Перед контролируемой генерацией подтвердите цели в исходном материале. После возвращения сюда список обновится.</p>}</section>;
}
