"use client";
import {useEffect,useRef,useState} from "react";
import {request} from "../lib/api";
import {confirmAction} from "../lib/ui-dialog";
import Icon from "./Icon";
import SearchField from "./SearchField";
import Form from "./Form";
import CreationDialog from "./CreationDialog";
type Purpose="Material"|"Test";
type Template={id:string;name:string;requirements:string;version:string;purpose:Purpose};
const normalize=(value:string)=>value.trim().replace(/\s+/g," ").toLocaleLowerCase();
const split=(value:string)=>value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);

export default function PreferenceTemplates({requirements,onApply,disabled,purpose="Material"}:{requirements:string;onApply:(value:string)=>void;disabled:boolean;purpose?:Purpose}){
 const [items,setItems]=useState<Template[]>([]),[input,setInput]=useState(""),[error,setError]=useState(""),[pending,setPending]=useState<string[]>([]),[busy,setBusy]=useState(false);
 const value=useRef(requirements);value.current=requirements;
 async function load(){setBusy(true);try{setItems(await request<Template[]>("/api/preference-templates?purpose="+purpose));setError("");}catch(e){setError(e instanceof Error?e.message:"Не удалось загрузить пожелания");}finally{setBusy(false);}}
 useEffect(()=>{void load();},[purpose]);
 async function remember(text:string){
  try{const saved=await request<Template>("/api/preference-templates/remember",{method:"POST",body:JSON.stringify({name:text,purpose})});setItems(old=>[...old.filter(x=>x.id!==saved.id),saved]);setPending(old=>old.filter(x=>x!==text));setError("");}
  catch(e){setPending(old=>Array.from(new Set([...old,text])));setError(e instanceof Error?e.message:"Не удалось сохранить пожелание.");}
 }
 function add(text:string,save:boolean){const parts=split(value.current);const next=split(text).filter(x=>!parts.some(y=>normalize(x)===normalize(y)));const result=[...parts,...next].join("\n");if(result.length>4000){setError("Общая длина пожеланий — до 4000 символов.");return;}value.current=result;onApply(result);setInput("");if(save&&next.length)void remember(text.trim());}
 const selected=split(requirements);
 const recommendations=items.filter(x=>!split(x.requirements).every(p=>selected.some(s=>normalize(s)===normalize(p)))&&(normalize(x.name).includes(normalize(input))||normalize(x.requirements).includes(normalize(input)))).slice(0,10);
 return <section className="wish-picker" aria-label="Пожелания для AI">
  <label>Пожелания для AI<input aria-label="Добавить пожелание для AI" maxLength={4000} disabled={disabled} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();if(input.trim())add(input,true);}}} placeholder="Например: дети 10–14 лет. Нажмите Enter"/></label>
  <div className="discipline-tags" aria-label="Выбранные пожелания">{selected.map((text,i)=><button key={i+text} type="button" disabled={disabled} aria-label={`Убрать пожелание: ${text}`} onClick={()=>{const next=split(value.current).filter((_,n)=>n!==i).join("\n");value.current=next;onApply(next);}}>{text} ×</button>)}</div>

  <p className="hint">Enter добавляет пожелание и сохраняет его в ваших личных шаблонах. Крестик убирает его только из текущей генерации.</p>
  <p className="editor-label">Ваши сохранённые пожелания</p>{busy&&<p role="status">Загружаем пожелания…</p>}
  <div className="discipline-tags">{recommendations.map(item=><button key={item.id} title={item.requirements} type="button" disabled={disabled} onClick={()=>add(item.requirements,false)}>+ {item.name}</button>)}</div>
  {!busy&&!recommendations.length&&<p className="hint">{items.length?"Нет других подходящих пожеланий. Введите новое.":"Сохранённых пожеланий пока нет. Добавьте первое через Enter."}</p>}
  <p className="hint">Создание, редактирование и удаление списка доступны в профиле преподавателя.</p>
  {error&&<p className="alert" role="alert">{error} <button type="button" disabled={disabled||busy} onClick={load}>Обновить список</button></p>}
  {pending.length>0&&<div role="status"><p>Не сохранены в личном списке: {pending.join("; ")}. К текущей генерации они уже добавлены.</p><button type="button" disabled={disabled} onClick={()=>{for(const text of pending)void remember(text);}}>Повторить сохранение пожеланий</button></div>}
 </section>;
}

export function PreferenceTemplateManager(){
 const [purpose,setPurpose]=useState<Purpose>("Material");
 const [items,setItems]=useState<Template[]>([]),[draft,setDraft]=useState<Template|null>(null),[baseline,setBaseline]=useState(""),[query,setQuery]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){setBusy(true);try{setItems(await request<Template[]>("/api/preference-templates?purpose="+purpose));setError("");}catch(e){setError(e instanceof Error?e.message:"Не удалось загрузить шаблоны");}finally{setBusy(false);}}
 useEffect(()=>{void load();},[purpose]);
 const dirty=!!draft&&JSON.stringify(draft)!==baseline;
 useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>event.preventDefault();window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
 async function close(){if(dirty&&!await confirmAction("Закрыть шаблон? Несохранённые изменения будут потеряны."))return;setDraft(null);setError("");}
 async function save(){if(!draft)return;setBusy(true);setError("");try{const result=await request<Template>("/api/preference-templates"+(draft.id?"/"+draft.id:""),{method:draft.id?"PUT":"POST",body:JSON.stringify({name:draft.name,requirements:draft.requirements,purpose:draft.purpose,...(draft.id?{version:draft.version}:{})})});setItems(old=>[...old.filter(x=>x.id!==result.id),result].sort((a,b)=>a.name.localeCompare(b.name)));setDraft(null);setNotice("Шаблон сохранён. Прежние материалы и генерации не изменены.");}catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить шаблон");}finally{setBusy(false);}}
 return <section className="editor" id="preference-templates">
  <div className="section-title"><h2>Мои шаблоны пожеланий</h2><button type="button" className="primary" disabled={busy} onClick={()=>{const next={id:"",name:"",requirements:"",version:"",purpose};setDraft(next);setBaseline(JSON.stringify(next));setError("");}}>Новый шаблон пожеланий</button></div>
  <div className="actions" role="group" aria-label="Тип шаблонов пожеланий"><button type="button" className={purpose==="Material"?"primary":""} aria-pressed={purpose==="Material"} disabled={busy} onClick={()=>setPurpose("Material")}>Для материалов</button><button type="button" className={purpose==="Test"?"primary":""} aria-pressed={purpose==="Test"} disabled={busy} onClick={()=>setPurpose("Test")}>Для тестов</button></div><p>Личные пожелания к генерации: возраст, длительность, стиль объяснения и другие условия. Фразы, добавленные через Enter в материале или тесте, появляются здесь автоматически.</p>
  <SearchField label="Поиск личных шаблонов" value={query} onChange={setQuery}/><button type="button" disabled={busy} onClick={load}>Обновить шаблоны</button>
  {busy&&!draft&&<p role="status">Загружаем шаблоны…</p>}{notice&&<p role="status">{notice}</p>}{error&&!draft&&<p className="alert" role="alert">{error}</p>}{!items.length&&!busy&&!error&&<p className="empty">У вас пока нет сохранённых пожеланий.</p>}
  <div className="catalog-grid">{items.filter(x=>normalize(x.name+" "+x.requirements).includes(normalize(query))).map(item=><article className="evidence-card" key={item.id}><h3>{item.name}</h3>{normalize(item.name)!==normalize(item.requirements)&&<p className="wish-text">{item.requirements}</p>}<div className="actions"><button type="button" title="Редактировать" aria-label={`Редактировать шаблон «${item.name}»`} disabled={busy} onClick={()=>{setDraft({...item});setBaseline(JSON.stringify(item));setError("");}}><Icon name="edit"/></button><button type="button" className="danger-button" title="Удалить" aria-label={`Удалить шаблон «${item.name}»`} disabled={busy} onClick={async()=>{if(!await confirmAction(`Удалить шаблон «${item.name}»? Материалы и история генераций останутся.`))return;setBusy(true);try{await request(`/api/preference-templates/${item.id}?version=${item.version}`,{method:"DELETE"});setItems(old=>old.filter(x=>x.id!==item.id));setNotice("Шаблон удалён. Материалы и история сохранены.");}catch(e){setError(e instanceof Error?e.message:"Не удалось удалить шаблон");}finally{setBusy(false);}}}><Icon name="trash"/></button></div></article>)}</div>
  {draft&&<CreationDialog title={draft.id?"Редактирование шаблона":"Новый шаблон пожеланий"} busy={busy} onClose={close}>{error&&<p className="alert" role="alert">{error}</p>}<Form noValidate onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={busy}><label>Название шаблона<input required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Текст пожелания<textarea aria-label="Текст пожелания" required maxLength={4000} rows={5} value={draft.requirements} onChange={e=>setDraft({...draft,requirements:e.target.value})}/></label><button className="primary">Сохранить шаблон</button><button type="button" onClick={close}>Отмена</button></fieldset></Form></CreationDialog>}
 </section>;
}
