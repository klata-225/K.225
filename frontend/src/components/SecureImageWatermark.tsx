import React from 'react';
import { ShieldCheck, Lock, EyeOff } from 'lucide-react';

interface SecureImageWatermarkProps {
  src: string;
  alt: string;
  className?: string;
  aspectRatio?: string;
  showBadge?: boolean;
  watermarkText?: string;
}

export default function SecureImageWatermark({
  src,
  alt,
  className = '',
  aspectRatio = 'aspect-[16/10]',
  showBadge = true,
  watermarkText = 'DOCUMENT PROTÉGÉ • SPECIMEN KLATA • NE PAS COPIER'
}: SecureImageWatermarkProps) {
  return (
    <div className={`relative overflow-hidden rounded-xl bg-slate-900 group select-none ${aspectRatio} ${className}`}>
      {/* Base Image */}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover pointer-events-none transition-all duration-300 group-hover:scale-105"
        onContextMenu={(e) => e.preventDefault()}
        draggable={false}
      />

      {/* Repeating Diagonal Watermark Overlay */}
      <div 
        className="absolute inset-0 pointer-events-none flex flex-col justify-around py-4 opacity-35 bg-slate-950/20 mix-blend-overlay rotate-[-15deg] scale-125"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: '16px 16px'
        }}
      >
        <div className="text-[10px] sm:text-xs font-black text-white/80 uppercase tracking-widest text-center whitespace-nowrap shadow-sm">
          {watermarkText}
        </div>
        <div className="text-[10px] sm:text-xs font-black text-amber-300/80 uppercase tracking-widest text-center whitespace-nowrap shadow-sm">
          KLATA SÉCURITÉ APDP-CI • USURPATION INTERDITE
        </div>
        <div className="text-[10px] sm:text-xs font-black text-white/80 uppercase tracking-widest text-center whitespace-nowrap shadow-sm">
          {watermarkText}
        </div>
      </div>

      {/* Protective Transparent Overlay to prevent right-click save */}
      <div 
        className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/20 pointer-events-auto"
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Top Security Badge */}
      {showBadge && (
        <div className="absolute top-2.5 left-2.5 right-2.5 flex justify-between items-center pointer-events-none z-10">
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-900/85 backdrop-blur-md border border-white/20 text-emerald-400 rounded-full text-[10px] font-extrabold shadow-lg">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>SÉCURISÉ APDP-CI</span>
          </div>

          <div className="flex items-center gap-1 px-2 py-0.5 bg-black/60 backdrop-blur-md border border-white/10 text-slate-300 rounded-md text-[9px] font-mono">
            <Lock className="w-2.5 h-2.5 text-amber-400" />
            <span>PROTÉGÉ</span>
          </div>
        </div>
      )}

      {/* Bottom Watermark Caption */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none z-10 text-[9px] text-white/90 font-medium px-2 py-1 bg-slate-900/80 backdrop-blur-sm rounded-lg border border-white/10">
        <span className="flex items-center gap-1">
          <EyeOff className="w-3 h-3 text-indigo-400" />
          Aperçu sécurisé avec filigrane
        </span>
        <span className="font-mono text-amber-300 font-bold">FILIGRANE ACTIF</span>
      </div>
    </div>
  );
}
