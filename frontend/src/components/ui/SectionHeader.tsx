import React from 'react';

interface SectionHeaderProps {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: 'center' | 'left';
  tone?: 'light' | 'dark';
}

export default function SectionHeader({ eyebrow, title, description, align = 'center', tone = 'light' }: SectionHeaderProps) {
  const isDark = tone === 'dark';

  return (
    <div className={`space-y-4 max-w-2xl ${align === 'center' ? 'mx-auto text-center' : 'text-left'}`}>
      {eyebrow && (
        <p className={`text-sm font-semibold ${isDark ? 'text-accent-300' : 'text-accent-700'}`}>
          {eyebrow}
        </p>
      )}
      <h2 className={`font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
        {title}
      </h2>
      {description && (
        <p className={`text-base leading-relaxed ${isDark ? 'text-indigo-100/80' : 'text-slate-600'}`}>
          {description}
        </p>
      )}
    </div>
  );
}
