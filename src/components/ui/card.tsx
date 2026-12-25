import type { ReactNode } from "react";

interface CardProps {
  title: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
  badge?: ReactNode;
  icon?: ReactNode;
  /** Lets other pages link straight to this card. */
  id?: string;
}

export function Card({ title, children, className = "", action, badge, icon, id }: CardProps) {
  return (
    <section id={id} className={`card ${className}`.trim()}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", marginBottom: "12px", gap: "10px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: "1 1 200px" }}>
          {icon}
          <h2 style={{ margin: 0 }}>{title}</h2>
        </div>
        {badge || action ? (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {badge}
            {action}
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
