"use client";
import {useEffect,useId,useRef} from "react";
export default function GenerationProgress({active,message}:{active:boolean;message:string}){
 const dialog=useRef<HTMLDialogElement>(null);const id=useId();
 useEffect(()=>{const node=dialog.current;if(active&&!node?.open)node?.showModal();if(!active&&node?.open)node.close();return()=>{if(node?.open)node.close();};},[active]);
 return <dialog ref={dialog} className="generation-progress" aria-labelledby={id} onCancel={event=>event.preventDefault()}><h2 id={id}>Готовим материал</h2><div role="status" aria-live="polite"><p>{message}</p><progress aria-label="Генерация материала выполняется"/><p className="hint">Дождитесь завершения. Не закрывайте и не обновляйте эту вкладку.</p></div></dialog>;
}
