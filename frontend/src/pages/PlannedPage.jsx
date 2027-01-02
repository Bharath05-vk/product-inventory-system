import { Link } from "react-router-dom";
import { Wrench } from "lucide-react";

export default function PlannedPage({ title, description }) {
  return (
    <>
      <header className="workspace-header"><div><h1>{title}</h1></div></header>
      <section className="panel route-panel planned-panel">
        <div className="planned-icon"><Wrench size={26}/></div>
        <h2>Planned module</h2>
        <p>{description}</p>
        <p>This module requires additional database tables and backend APIs. We will implement it in a later phase.</p>
        <Link to="/dashboard" className="button button-outline">Back to dashboard</Link>
      </section>
    </>
  );
}
