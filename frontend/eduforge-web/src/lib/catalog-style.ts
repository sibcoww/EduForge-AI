// A subject keeps its visual spine when cards are filtered or reordered.
export function materialTitle(subject:string,title:string):string {
 const prefix=subject.trim();let topic=title.trim();
 if(!prefix)return topic;
 const separator=topic.indexOf(":");
 if(separator>=0&&topic.slice(0,separator).trim().toLocaleLowerCase()===prefix.toLocaleLowerCase())topic=topic.slice(separator+1).trim();
 return topic?`${prefix}: ${topic}`:prefix;
}
export function subjectTone(subject:string):"violet"|"sage"|"sand" {
 const key=subject.trim().toLocaleLowerCase("ru-RU");
 let hash=0;for(const c of key)hash=(hash*31+c.charCodeAt(0))>>>0;
 return (["violet","sage","sand"] as const)[hash%3];
}
