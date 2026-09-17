import React from 'react';

type Variant = 'primary' | 'secondary' | 'success' | 'ghost' | 'inverse';
type Size = 'md' | 'lg';

interface ButtonProps {
  variant?: Variant;
  size?: Size;
  children?: React.ReactNode;
  className?: string;
  type?: 'button' | 'submit';
  disabled?: boolean;
  id?: string;
  /** Rattache le bouton à un formulaire par son id */
  form?: string;
  onClick?: () => void;
}

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm shadow-indigo-900/10',
  secondary: 'bg-white text-slate-900 border border-slate-200 hover:border-slate-300 hover:bg-slate-50',
  success: 'bg-emerald-700 text-white hover:bg-emerald-800 shadow-sm shadow-emerald-900/10',
  ghost: 'text-slate-700 hover:bg-slate-100',
  inverse: 'bg-white text-indigo-700 hover:bg-indigo-50',
};

const SIZES: Record<Size, string> = {
  md: 'min-h-11 px-4 text-sm rounded-xl',
  lg: 'min-h-13 px-6 text-base rounded-2xl',
};

export default function Button({ variant = 'primary', size = 'md', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}
