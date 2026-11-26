import MaterialWorkspace from "../../../components/MaterialWorkspace";
export default async function MaterialPage({params}:{params:Promise<{id:string}>}){const {id}=await params;return <MaterialWorkspace key={id} initialId={id}/>;}
