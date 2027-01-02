import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { LayoutDashboard, Package, ClipboardList, ShoppingCart, Layers3, Import, ChartNoAxesCombined, Users, UserRound, ChevronDown, LogOut, Settings, ShieldCheck, RotateCcw, DatabaseBackup, Menu } from "lucide-react";
import { Brand } from "./Login.jsx";

function LinkItem({ to, label, icon: Icon }) {
  return (
    <NavLink to={to} end className={({ isActive }) => "nav-item" + (isActive ? " active" : "")}>
      {Icon && <Icon size={19} />}
      <span>{label}</span>
    </NavLink>
  );
}

function MenuGroup({ label, icon: Icon, prefix, items }) {
  const { pathname } = useLocation();
  const [expanded, setExpanded] = useState(pathname.startsWith(prefix));

  useEffect(() => {
    if (pathname.startsWith(prefix)) setExpanded(true);
  }, [pathname, prefix]);

  const visible = expanded;
  return (
    <div className="nav-group">
      <button className="nav-item nav-group-button" aria-expanded={visible}
        onClick={() => setExpanded(old => !old)}>
        <Icon size={19} />
        <span>{label}</span>
        <ChevronDown size={15} className={visible ? "group-chevron open" : "group-chevron"} />
      </button>
      {visible && <div className="nav-submenu">
        {items.map(item => <LinkItem key={item.to} {...item} />)}
      </div>}
    </div>
  );
}

export default function Sidebar({ user, role, onLogout }) {
  const [open,setOpen]=useState(false);
  const {pathname}=useLocation();
  useEffect(()=>setOpen(false),[pathname]);
  return (
    <aside className="sidebar phase-sidebar">
      <Brand />
      <button className="mobile-menu-toggle" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Menu size={22}/></button>
      <nav className={"navigation phase-navigation"+(open?" mobile-open":"")} aria-label="Inventory navigation">
        <LinkItem to="/dashboard" label="Dashboard" icon={LayoutDashboard} />
        <LinkItem to="/products" label="Stock items" icon={Package} />
        <LinkItem to="/purchases" label="Purchase orders" icon={ClipboardList} />
        <LinkItem to="/sales" label="Sales orders" icon={ShoppingCart} />

        <MenuGroup label="Masters" icon={Layers3} prefix="/masters" items={[
          { to: "/masters/customers", label: "Customers" },
          { to: "/masters/suppliers", label: "Suppliers" },
          { to: "/masters/categories", label: "Stock categories" },
          { to: "/masters/taxes", label: "Tax settings" }
        ]} />

        {role === "admin" && <MenuGroup label="Import data" icon={Import} prefix="/import" items={[
          { to: "/import/products", label: "Import products" }
        ]} />}

        <MenuGroup label="Reports" icon={ChartNoAxesCombined} prefix="/reports" items={[
          { to: "/reports/inventory", label: "Inventory report" },
          { to: "/reports/low-stock", label: "Low stock report" },
          { to: "/reports/activity", label: "Daily activity report" },
          { to: "/reports/sales", label: "Sales report" },
          { to: "/reports/purchases", label: "Purchase report" },
          { to: "/reports/sales-outstanding", label: "Sales outstanding" },
          { to: "/reports/purchase-outstanding", label: "Purchase outstanding" },
          { to: "/reports/purchase-details", label: "Purchase order details" },
          { to: "/reports/returns", label: "Returns & cancellations", icon: RotateCcw }
        ]} />

        {role === "admin" && <>
          <LinkItem to="/users" label="Manage users" icon={Users} />
          <LinkItem to="/settings" label="Business settings" icon={Settings} />
          <LinkItem to="/backup" label="Backup & restore" icon={DatabaseBackup} />
          <LinkItem to="/audit" label="Audit logs" icon={ShieldCheck} />
        </>}
        <LinkItem to="/profile" label="My profile" icon={UserRound} />
      </nav>

      <div className="sidebar-footer">
        <div className="user-avatar">{user.charAt(0).toUpperCase()}</div>
        <div className="user-detail">
          <strong>{user}</strong>
          <span>{role === "admin" ? "Administrator" : "Staff"}</span>
        </div>
        <button className="logout-button" onClick={onLogout} aria-label="Log out" title="Log out"><LogOut size={19} /></button>
      </div>
    </aside>
  );
}
