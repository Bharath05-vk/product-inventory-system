import { ShieldCheck, UserRound } from "lucide-react";

export default function Profile({ user, role }) {
  return (
    <>
      <header className="workspace-header"><div><h1>My profile</h1><p>Your currently authenticated account.</p></div></header>
      <section className="panel route-panel profile-panel">
        <div className="profile-avatar"><UserRound size={29}/></div>
        <h2>{user}</h2>
        <div className="profile-role"><ShieldCheck size={18}/> {role === "admin" ? "Administrator" : "Staff"}</div>
        <div className="profile-info"><strong>Access permissions</strong><p>{role === "admin" ? "Manage products, categories, contacts, tax rates, imports, users and payments; record orders and view reports." : "View categories, contacts and tax rates, add or update products, record orders and view reports. Product deletion, payments after an order, category, contact, tax, import and user management are restricted."}</p></div>
      </section>
    </>
  );
}
