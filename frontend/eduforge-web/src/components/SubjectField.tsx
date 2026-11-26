"use client";
import { useEffect, useId, useState } from "react";
import { request } from "../lib/api";
export type SubjectOption = {id:string;name:string};
export function useSubjects() {
  const [subjects,setSubjects]=useState<SubjectOption[]>([]),[error,setError]=useState("");
  async function reload(){try{setSubjects(await request<SubjectOption[]>("/api/subjects"));setError("");}catch(e){setError(e instanceof Error?e.message:"Не удалось загрузить предметы");}}
  useEffect(()=>{void reload();},[]);
  return {subjects,error,reload};
}
export async function proposeSubject(name:string){return request<{status:string}>("/api/subjects",{method:"POST",body:JSON.stringify({name})});}
export default function SubjectField({value,onChange,disabled=false,label="Предмет",required=true}:{value:string;onChange:(value:string)=>void;disabled?:boolean;label?:string;required?:boolean}){
  const id=useId();const {subjects,error,reload}=useSubjects();
  const [notice,setNotice]=useState(""),[submitting,setSubmitting]=useState(false);
  const matching=subjects.filter(x=>x.name.toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())).slice(0,8);
  return <div><label>{label}<input list={id} required={required} disabled={disabled} maxLength={100} value={value} onChange={e=>{setNotice("");onChange(e.target.value);}} placeholder="Найдите предмет или введите свой"/></label><datalist id={id}>{subjects.map(x=><option key={x.id} value={x.name}/>)}</datalist><div className="discipline-tags">{matching.map(x=><button key={x.id} type="button" disabled={disabled} onClick={()=>onChange(x.name)}>{x.name}</button>)}</div>{error?<p className="hint">Справочник недоступен. Своё название можно использовать. <button type="button" disabled={disabled} onClick={reload}>Повторить загрузку</button></p>:<p className="hint">Своё название можно использовать сразу. После сохранения оно будет предложено администратору для общего справочника.</p>}{value.trim()&&!subjects.some(x=>x.name.toLocaleLowerCase()===value.trim().toLocaleLowerCase())&&<button type="button" disabled={disabled||submitting} onClick={async()=>{setSubmitting(true);try{const result=await proposeSubject(value);setNotice(result.status==="Approved"?"Предмет уже одобрен.":result.status==="Rejected"?"Название отклонено для общего справочника. Для личного материала его можно использовать.":"Название отправлено на проверку администратору.");}catch(e){setNotice(e instanceof Error?e.message:"Не удалось отправить предложение");}finally{setSubmitting(false);}}}>Предложить предмет в справочник</button>}{notice&&<p role="status">{notice}</p>}</div>;
}
