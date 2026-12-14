import * as React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outlined' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({ 
  className = '', 
  variant = 'primary', 
  size = 'md', 
  children, 
  ...props 
}: ButtonProps) {
  let baseClass = "inline-flex items-center justify-center font-semibold rounded-lg transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-orange-500/50 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98] ";

  // Variants
  if (variant === 'primary') {
    baseClass += "bg-orange-500 hover:bg-orange-600 text-white shadow-md shadow-orange-500/20";
  } else if (variant === 'secondary') {
    baseClass += "bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700";
  } else if (variant === 'outlined') {
    baseClass += "bg-transparent hover:bg-zinc-900 text-white border border-zinc-700";
  } else if (variant === 'ghost') {
    baseClass += "bg-transparent hover:bg-zinc-800 text-zinc-300 hover:text-white";
  } else if (variant === 'danger') {
    baseClass += "bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20";
  }

  // Sizes with exactly 2x horizontal padding compared to vertical padding
  if (size === 'sm') {
    baseClass += " text-xs py-1.5 px-3";
  } else if (size === 'lg') {
    baseClass += " text-base py-3 px-6 rounded-xl";
  } else {
    // md (default)
    baseClass += " text-sm py-2 px-4";
  }

  return (
    <button className={`${baseClass} ${className}`} {...props}>
      {children}
    </button>
  );
}
