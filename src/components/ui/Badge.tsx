import * as React from "react";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'orange';
}

export function Badge({ className = '', variant = 'default', children, ...props }: BadgeProps) {
  let baseClass = "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide uppercase whitespace-nowrap border ";

  if (variant === 'default') {
    baseClass += "bg-zinc-800 text-zinc-300 border-zinc-700";
  } else if (variant === 'success') {
    baseClass += "bg-emerald-950/40 text-emerald-400 border-emerald-500/30";
  } else if (variant === 'warning') {
    baseClass += "bg-yellow-950/40 text-yellow-400 border-yellow-500/30";
  } else if (variant === 'danger') {
    baseClass += "bg-red-950/40 text-red-400 border-red-500/30";
  } else if (variant === 'info') {
    baseClass += "bg-blue-950/40 text-blue-400 border-blue-500/30";
  } else if (variant === 'orange') {
    baseClass += "bg-orange-950/40 text-orange-400 border-orange-500/30";
  }

  return (
    <span className={`${baseClass} ${className}`} {...props}>
      {children}
    </span>
  );
}
