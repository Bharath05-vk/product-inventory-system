import { useEffect,useState } from "react";
import { apiRequest } from "../api.js";
import { dateLabel,downloadTable } from "./OrderPages.jsx";
import { ArrowLeft, ArrowRight, Download, RefreshCw } from "lucide-react";

export default function AuditPage(){
  const [records,setRecords]=useState([]),[search,setSearch]=useState(""),[query,setQuery]=useState(""),[page,setPage]=useState(1),[more,setMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState("");
  async function load(){
    setLoading(true);setError("");
    try{const data=await apiRequest("/api/audit?page="+page+"&search="+encodeURIComponent(query));setRecords(data.records);setMore(data.hasMore);}
    catch(err){setError(err.message);setRecords([]);setMore(false);}
    finally{setLoading(false);}
  }
  useEffect(()=>{load();},[page,query]);
  function submit(e){e.preventDefault();if(page===1&&query===search.trim())load();else{setPage(1);setQuery(search.trim());}}
  return <>
    <header className="workspace-header"><div><h1>Audit logs</h1><p>Successful account and inventory actions recorded since this update.</p></div><button className="button button-outline" disabled={loading||!records.length} onClick={()=>downloadTable("audit-page-"+page+".csv",["Date","User","Role","Action","Target"],records.map(r=>[dateLabel(r.created_at),r.actor,r.role,r.action,r.target]))}><Download size={17}/> Export page</button></header>
    {error&&<div className="route-error">{error}</div>}
    <section className="panel table-panel"><div className="panel-heading table-title"><div><h2>Activity history</h2><p>Page {page} · up to 50 entries</p></div><button className="button button-outline" disabled={loading} onClick={load}><RefreshCw size={16}/> Refresh</button></div>
      <form className="table-toolbar" onSubmit={submit}><input type="search" aria-label="Search audit log" placeholder="User, action or target" value={search} onChange={e=>setSearch(e.target.value)} maxLength={100}/><button className="button button-primary" disabled={loading}>Search</button></form>
      <div className="table-scroll"><table className="detail-table"><thead><tr><th>Date</th><th>User</th><th>Role</th><th>Action</th><th>Target</th></tr></thead><tbody>{!loading&&records.map(r=><tr key={r.id}><td>{dateLabel(r.created_at)}</td><td>{r.actor}</td><td>{r.role}</td><td>{r.action}</td><td className="wrap-cell">{r.target}</td></tr>)}{(loading||!records.length)&&<tr><td colSpan={5} className="route-empty">{loading?"Loading audit log…":"No matching activity"}</td></tr>}</tbody></table></div>
      <div className="audit-pagination"><button className="button button-outline" disabled={loading||page===1} onClick={()=>setPage(p=>p-1)}><ArrowLeft size={16}/> Previous</button><button className="button button-outline" disabled={loading||!more} onClick={()=>setPage(p=>p+1)}>Next <ArrowRight size={16}/></button></div>
    </section>
  </>;
}
