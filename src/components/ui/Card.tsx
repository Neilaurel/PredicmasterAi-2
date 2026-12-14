import * as React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'accent' | 'outlined';
}

export function Card({ className = '', variant = 'default', children, ...props }: CardProps) {
  let baseClass = "rounded-xl border p-5 transition-all duration-200 ";
  
  if (variant === 'default') {
    baseClass += "bg-zinc-900/80 border-zinc-800/85 backdrop-blur-sm shadow-lg shadow-black/30";
  } else if (variant === 'accent') {
    // Elegant sporty accent with clean orange/amber borders
    baseClass += "bg-zinc-950 border-orange-500/40 shadow-[0_4px_20px_-4px_rgba(249,115,22,0.15)]";
  } else {
    baseClass += "bg-transparent border-zinc-800";
  }

  return (
    <div className={`${baseClass} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`flex flex-col space-y-1.5 mb-4 ${className}`} {...props} />;
}

export function CardTitle({ className = '', ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={`text-lg font-bold text-white tracking-wide ${className}`} {...props} />;
}

export function CardContent({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`text-zinc-300 text-sm leading-relaxed ${className}`} {...props} />;
}
