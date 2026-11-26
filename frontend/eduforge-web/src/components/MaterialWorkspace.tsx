"use client";
import Form from "./Form";
import SubjectField, {proposeSubject} from "./SubjectField";
import BriefObjectives from "./BriefObjectives";
import {LearningPlanEditor} from "./ControlledTest";
import type {LearningContext} from "../lib/learning";
import PreferenceTemplates from "./PreferenceTemplates";
import { useCallback, useEffect, useRef, useState } from "react";
import { subjectTone, materialTitle } from "../lib/catalog-style";
import WorkspaceHeader from "./WorkspaceHeader";
import SearchField from "./SearchField";
import Icon from "./Icon";
import { confirmAction } from "../lib/ui-dialog";
import AuthForm, { type Teacher } from "./AuthForm";
import MaterialEditor from "./MaterialEditor";
import SourcePicker, { type SourceSelection } from "./SourcePicker";
import GenerationPassport, { MaterialSourceEvidence, type RunDetail } from "./GenerationPassport";
import CopyUpdates from "./CopyUpdates";
import GenerationProgress from "./GenerationProgress";
import PublicationControls from "./PublicationControls";
import { ApiError, request } from "../lib/api";
import { useRouter } from "next/navigation";
import { materialFingerprint } from "../lib/material-content";
import TeacherNavigation, { allowNavigation } from "./TeacherNavigation";
type Material = { id: string; title: string; subject: string; content: string; level: string; language: string; updatedAt: string; generationRunId: string | null };
const blank = { title: "", subject: "", content: "", level: "Начинающий", language: "Русский", generationRunId: null as string | null };
const comparableContent = materialFingerprint;
export default function MaterialWorkspace({initialId=null,createMode=false}:{initialId?:string|null;createMode?:boolean}) {
  const editing=!!initialId||createMode;
  const [setupComplete,setSetupComplete]=useState(!createMode);
  const [generating,setGenerating]=useState(false);
  const generationInFlight=useRef(false);
  const router = useRouter();
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [checking, setChecking] = useState(true);
  const currentTeacher = useRef<string | null>(null);
  const loadedOwner = useRef<string | null>(null);
  currentTeacher.current = teacher?.id ?? null;
  const [materials, setMaterials] = useState<Material[]>([]);
  const [draft, setDraft] = useState(blank);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState(""); const [requirements, setRequirements] = useState("");
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const [creating, setCreating] = useState(createMode);
  const [sourceSelection, setSourceSelection] = useState<SourceSelection[]>([]);
  const [generationPreview, setGenerationPreview] = useState<{content:string; generationRunId:string} | null>(null);
  const [preservePrevious, setPreservePrevious] = useState(false);
  const [loadingParameters, setLoadingParameters] = useState(false);
  const [parameterError, setParameterError] = useState("");
  const [goals,setGoals]=useState<string[]>([]);
  const [confirmedGoals,setConfirmedGoals]=useState("");
  const [goalsDirty,setGoalsDirty]=useState(false);
  const [suggestingGoals,setSuggestingGoals]=useState(false);
  const brief={subject:draft.subject,topic:draft.title,requirements,level:draft.level,language:draft.language};
  const conditionsKey=JSON.stringify({brief,sources:sourceSelection});
  const confirmationKey=conditionsKey+"|"+JSON.stringify(goals.map(x=>x.trim()));
  const goalsConfirmed=goals.length>0&&confirmedGoals===confirmationKey;
  const onGoalsLoaded=useCallback((source:LearningContext|null)=>{
    if(!source)return;
    const next=source.objectives.map(o=>o.text);
    setGoals(next);
    setConfirmedGoals(source.planNeedsReview?"":conditionsKey+"|"+JSON.stringify(next.map(x=>x.trim())));
  },[conditionsKey]);

  useEffect(() => {
    setGenerationPreview(null); setPreservePrevious(false); setRequirements(""); setSourceSelection([]); setParameterError("");
    const runId = materials.find(m => m.id === selected)?.generationRunId;
    if (!selected || !runId) { setLoadingParameters(false); return; }
    const controller = new AbortController(); setLoadingParameters(true);
    void request<RunDetail>(`/api/generations/${runId}`, {signal:controller.signal}).then(run => {
      if (controller.signal.aborted) return;
      const parameters = run.parameters as {requirements?:string};
      setRequirements(parameters?.requirements ?? "");
      if (run.kind === "SourceMaterial" && Array.isArray(run.sources)) {
        const groups = new Map<string,string[]>();
        for (const source of run.sources as {documentId:string;sectionId:string}[]) {
          if (!source.documentId || !source.sectionId) continue;
          groups.set(source.documentId, [...(groups.get(source.documentId) ?? []), source.sectionId]);
        }
        setSourceSelection(Array.from(groups, ([documentId, sectionIds]) => ({documentId, sectionIds:Array.from(new Set(sectionIds))})));
      }
    }).catch(ex => { if (!controller.signal.aborted) setParameterError(ex.message); }).finally(() => { if (!controller.signal.aborted) setLoadingParameters(false); });
    return () => controller.abort();
  }, [selected]);
  const original = materials.find(item => item.id === selected) ?? blank;
  const contentDirty = !!generationPreview || draft.title !== original.title || draft.subject !== original.subject || comparableContent(draft.content) !== comparableContent(original.content) || draft.level !== original.level || draft.language !== original.language;
  const dirty=contentDirty||goalsDirty||suggestingGoals||(!selected&&goals.length>0&&!goalsConfirmed);
  useEffect(() => {
    if (!dirty && !generating) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty,generating]);
  function failure(ex: unknown) {
    if (ex instanceof ApiError && ex.status === 401) { setTeacher(null); setMaterials([]); setDraft(blank); setSelected(null); }
    setError(ex instanceof Error ? ex.message : "Проверьте подключение к серверу.");
  }
  useEffect(() => { void request<Teacher>("/api/auth/me").then(setTeacher).catch(ex => { if (!(ex instanceof ApiError && ex.status === 401)) setError("Не удалось подключиться к серверу."); }).finally(() => setChecking(false)); }, []);
  async function load() {
    const owner = teacher?.id;
    setLoading(true); setError("");
    try { const result = await request<Material[]>("/api/materials"); if (currentTeacher.current === owner) { setMaterials(result); if (loadedOwner.current !== owner) { loadedOwner.current = owner ?? null; const id = initialId ?? new URLSearchParams(window.location.search).get("materialId"); if(id&&!editing){router.replace("/materials/"+encodeURIComponent(id));return;} const material = result.find(item => item.id === id); if (material) { setSelected(material.id); setDraft(material); } else if(initialId){setError("Материал не найден или недоступен.");} } } }
    catch (ex) { if (currentTeacher.current === owner) failure(ex); } finally { if (currentTeacher.current === owner) setLoading(false); }
  }
  useEffect(() => { if (teacher) void load(); }, [teacher]);
  useEffect(()=>{if(!teacher||editing)return;const refresh=()=>{void load();};window.addEventListener("focus",refresh);return()=>window.removeEventListener("focus",refresh);},[teacher,editing]);
  async function save(event: React.FormEvent) {
    if(goalsDirty||(!selected&&goals.length>0&&!goalsConfirmed)){event.preventDefault();setError("Сначала проверьте и подтвердите учебные цели в разделе «Цели и пожелания».");return;}
    if (!setupComplete) {event.preventDefault();setError("Сначала сгенерируйте материал или откройте пустой редактор.");return;}
    if (generationPreview) { event.preventDefault(); setError("Сначала примените новую версию или оставьте текущий материал."); return; }
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const material = await request<Material>(`/api/materials${selected ? `/${selected}` : ""}`, { method: selected ? "PUT" : "POST", body: JSON.stringify({...draft, objectives:!selected&&goalsConfirmed?goals.map(x=>x.trim()):undefined, preservePrevious, expectedUpdatedAt: selected ? materials.find(m=>m.id===selected)?.updatedAt : null}) });
      setPreservePrevious(false);
      setSelected(material.id); setDraft(material); setCreating(false); setQuery("");
      setMaterials(current => [material, ...current.filter(item => item.id !== material.id)]);
      setMessage("Материал сохранён");
      if(createMode)router.replace("/materials/"+material.id);
      void proposeSubject(material.subject).catch(()=>setMessage("Материал сохранён. Предложение предмета не отправлено — нажмите «Предложить предмет в справочник», чтобы повторить."));
      if (preservePrevious) void load();
    } catch (ex) { failure(ex); } finally { setBusy(false); }
  }
  async function generate() {
    if(generationInFlight.current||suggestingGoals)return;
    if(!goalsConfirmed||goalsDirty){setError("Сначала проверьте и подтвердите учебные цели материала.");return;}
    if (selected && dirty) { setError("Сначала сохраните изменения материала перед созданием новой версии."); return; }
    if (!draft.title.trim() || !draft.subject.trim()) { setError("Укажите тему в названии и предмет для генерации."); return; }
    if (!selected && draft.content && !await confirmAction("Заменить содержание черновика новым AI-материалом?")) return;
    generationInFlight.current=true;setGenerating(true);
    setBusy(true); setError(""); setMessage("AI готовит материал…");
    try {
      const parameters = { subject: draft.subject, topic: draft.title, level: draft.level, language: draft.language, requirements, objectives:goals.map(x=>x.trim()) };
      const result = await request<{content: string; generationRunId: string}>(sourceSelection.length ? "/api/ai/material/from-sources" : "/api/ai/material", { method: "POST", body: JSON.stringify(sourceSelection.length ? { material: parameters, sources: sourceSelection } : parameters) });
      if (selected) { setGenerationPreview(result); setMessage("Новая версия готова для просмотра. Текущий текст не изменён."); }
      else {
        const candidate={...draft,content:result.content,generationRunId:result.generationRunId,objectives:goals.map(x=>x.trim())};
        setDraft(candidate);setSetupComplete(true);setMessage("Материал готов. Сохраняем…");
        const material=await request<Material>("/api/materials",{method:"POST",body:JSON.stringify(candidate)});
        setMaterials(current=>[material,...current.filter(x=>x.id!==material.id)]);setSelected(material.id);setDraft(material);setCreating(false);
        void proposeSubject(material.subject).catch(()=>{});
        setMessage("Материал создан. Можно редактировать содержание.");router.replace("/materials/"+material.id);
      }
    } catch (ex) { setMessage(""); failure(ex); } finally { generationInFlight.current=false;setGenerating(false);setBusy(false); }
  }
  async function logout() {
    if (dirty && !await confirmAction("Выйти? Несохранённые изменения будут потеряны.")) return;
    setBusy(true);
    try { await request("/api/auth/logout", { method: "POST" }); setTeacher(null); setMaterials([]); setDraft(blank); setSelected(null); setRequirements(""); setMessage(""); }
    catch (ex) { failure(ex); } finally { setBusy(false); }
  }
  if (checking) return <p className="empty">Открываем ваше пространство…</p>;
  if (!teacher) return <>{error && <p className="alert" role="alert">{error}</p>}<AuthForm onLogin={value => { setTeacher(value); setError(""); }}/></>;
  async function removeMaterial(){if(!selected)return;if(!await confirmAction(`Удалить материал «${draft.title}»? Публикация и ссылка закроются. Связанные тесты сохранятся без исходного урока и контроля оснований. Сессии и результаты останутся.`))return;setBusy(true);setError("");try{await request(`/api/materials/${selected}`,{method:"DELETE"});setMaterials(current=>current.filter(m=>m.id!==selected));setSelected(null);setDraft(blank);setRequirements("");setSourceSelection([]);setMessage("Материал удалён");router.replace("/");}catch(ex){failure(ex);}finally{setBusy(false);}}
  const editor = (<section className="editor"><div className="section-title">{selected && <button type="button" className="action-link" onClick={async () => { if (await allowNavigation(dirty)) router.push(`/tests?materialId=${selected}`); }}>Тесты по материалу →</button>}{selected&&<button type="button" className="danger-button" disabled={busy} onClick={removeMaterial}>Удалить материал</button>}</div>
        <Form noValidate onSubmit={save}><fieldset disabled={busy||suggestingGoals}><label>Название / тема<input required maxLength={200} placeholder="Например, цикл for в Python" value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label><SubjectField value={draft.subject} onChange={subject=>setDraft({...draft,subject})} disabled={busy}/><div className="fields"><label>Уровень<select aria-label="Уровень" value={draft.level} onChange={e => setDraft({ ...draft, level: e.target.value })}><option>Начинающий</option><option>Средний</option><option>Продвинутый</option></select></label><label>Язык<select aria-label="Язык" value={draft.language} onChange={e => setDraft({ ...draft, language: e.target.value })}><option>Русский</option><option>Қазақша</option><option>English</option></select></label></div><details className="generation-passport" key={selected??"new-parameters"} open={selected?undefined:true}><summary>{selected ? "Цели и пожелания" : "Цели и пожелания к материалу"}</summary>{selected&&<p className="hint">Измените условия и создайте новую версию для просмотра. При сохранении прежний текст останется отдельной частной копией. Связанные тесты потребуется проверить.</p>}{loadingParameters&&<p role="status">Загружаем исходные параметры…</p>}{parameterError&&<p className="alert" role="alert">Не удалось загрузить параметры: {parameterError}. Закройте и откройте материал, чтобы повторить.</p>}<fieldset disabled={busy||loadingParameters||!!parameterError}><PreferenceTemplates key={selected??"new"} requirements={requirements} onApply={setRequirements} disabled={busy||loadingParameters}/><SourcePicker key={selected ?? "new"} selected={sourceSelection} onChange={setSourceSelection} disabled={busy}/>{selected?<><LearningPlanEditor key={selected+(materials.find(m=>m.id===selected)?.updatedAt??"")} materialId={selected} disabled={busy||(contentDirty&&!goalsDirty)} onLoaded={onGoalsLoaded} onDirty={setGoalsDirty}/>{!goalsConfirmed&&<p className="hint">После изменения вводных подтвердите цели в этом разделе перед новой генерацией.</p>}</>:<BriefObjectives brief={brief} sources={sourceSelection} goals={goals} onChange={next=>{setGoals(next);setConfirmedGoals("");}} confirmed={goalsConfirmed} onConfirm={()=>setConfirmedGoals(confirmationKey)} disabled={busy} onBusyChange={setSuggestingGoals}/>}<button type="button" disabled={busy||suggestingGoals||loadingParameters||!!parameterError||!!generationPreview||!goalsConfirmed||goalsDirty} onClick={generate}>{selected ? "✦ Создать новую версию по целям" : sourceSelection.length ? "✦ Сгенерировать по выбранным источникам" : "✦ Сгенерировать с AI по теме"}</button></fieldset>{selected&&draft.generationRunId&&<GenerationPassport key={draft.generationRunId} id={draft.generationRunId}/>}</details></fieldset>
        {generationPreview&&<section className="learning-panel" aria-label="Предпросмотр новой версии"><h3>Новая версия с AI</h3><p>Проверьте результат. Применение изменит только черновик; для записи нажмите «Сохранить материал».</p><MaterialEditor content={generationPreview.content} disabled readOnly/><button type="button" disabled={busy} onClick={async()=>{if(!await confirmAction("Применить новую версию к черновику? При сохранении прежний материал останется отдельной копией, а связанные тесты потребуют проверки.",{title:"Применить новую версию?",label:"Применить"}))return;setDraft(current=>({...current,...generationPreview}));setPreservePrevious(true);setGenerationPreview(null);setMessage("Новая версия применена к черновику. Сохраните материал.");}}>Применить к черновику</button><button type="button" disabled={busy} onClick={()=>{setGenerationPreview(null);setMessage("Новая версия отклонена. Текущий текст сохранён.");}}>Оставить текущий материал</button></section>}{setupComplete?<><p className="editor-label">Содержание</p><MaterialEditor content={draft.content} disabled={busy||goalsDirty} onChange={content => setDraft(current => ({ ...current, content }))}/><footer><span role="status">{message}</span><button className="primary" disabled={busy||!!generationPreview||goalsDirty||(!selected&&goals.length>0&&!goalsConfirmed)}>{busy ? "Подождите…" : "Сохранить материал"}</button></footer></>:<button type="button" disabled={busy} onClick={()=>setSetupComplete(true)}>Открыть пустой редактор без AI</button>}</Form>
        {!selected && draft.generationRunId && <GenerationPassport key={draft.generationRunId} id={draft.generationRunId}/>}
        {selected && draft.generationRunId && <MaterialSourceEvidence materialId={selected} refreshKey={materials.find(m => m.id === selected)?.updatedAt ?? ""}/>}
        {selected && <CopyUpdates key={selected+"copy"} id={selected} kind="material" disabled={busy||dirty} onUpdated={()=>{window.location.reload();}}/>}
        {selected && <PublicationControls key={selected} materialId={selected} disabled={busy || dirty}/>}
      </section>);
  const filtered = materials.filter(item => `${item.title} ${item.subject}`.toLowerCase().includes(query.toLowerCase()));
  return <><div className="workspace">
    <aside><TeacherNavigation active="materials" dirty={dirty} isAdmin={teacher.isAdmin} name={teacher.name}/></aside>
    <main><WorkspaceHeader section="materials" name={teacher.name} busy={busy} onLogout={logout}/>
      {!editing&&<section className="intro"><p className="eyebrow">БИБЛИОТЕКА ПРЕПОДАВАТЕЛЯ</p><h1>От идеи —<br/><span>к готовому уроку.</span></h1><p>Ваши материалы, наглядные объяснения и новые открытия.</p></section>}
      {error && <div role="alert" className="alert">{error}</div>}
      {!selected&&!creating&&message&&<p className="notice" role="status">{message}</p>}<div className="columns catalogue">{!editing&&<section className="library"><div className="section-title"><h2>Мои материалы <span>{materials.length}</span></h2><a href="/materials/new" target="_blank" rel="noopener noreferrer" className="primary create-button material-tab-link"><Icon name="plus" size={18}/> Новый материал</a></div>
        <SearchField label="Поиск материалов" placeholder="Найти материал по названию или предмету" value={query} onChange={setQuery}/>
        {loading ? <p className="empty">Загружаем библиотеку…</p> : filtered.length === 0 ? <div className="empty"><strong>{query ? "Ничего не найдено" : "Здесь начнётся ваша библиотека"}</strong><p>{query ? "Попробуйте другой запрос." : "Нажмите «+ Новый», чтобы создать первый материал."}</p><button onClick={load}>Обновить</button></div> : <div className="catalog-grid">{filtered.map(item => <article className="material" key={item.id} data-tone={subjectTone(item.subject)}><div className="catalog-card-top"><span className="tag">{item.subject}</span><Icon name="book" size={26}/></div><a className="material-main-link" href={`/materials/${item.id}`}><h3>{materialTitle(item.subject,item.title)}</h3></a><small>{item.level} · {item.language} · {new Date(item.updatedAt).toLocaleDateString("ru-RU")}</small><a className="card-open" href={`/materials/${item.id}`} target="_blank" rel="noopener noreferrer">Открыть в новой вкладке <Icon name="arrow" size={17}/></a></article>)}</div>}
      </section>}{editing&&<section className="material-page"><div className="section-title"><h1>{createMode&&!selected?"Новый материал":"Материал"}</h1><button type="button" disabled={busy} onClick={async()=>{if(await allowNavigation(dirty))router.push("/");}}>К списку материалов</button></div>{loading&&initialId?<p role="status">Открываем материал…</p>:initialId&&!selected?<p className="empty">Материал недоступен. Вернитесь к списку или обновите страницу.</p>:<>{!setupComplete&&<p className="hint">Укажите тему, предмет и пожелания. Предложите и подтвердите учебные цели, затем сгенерируйте материал. После генерации откроется полный редактор.</p>}{editor}</>}</section>}</div>
    </main></div><GenerationProgress active={generating} message={message}/></>;
}
