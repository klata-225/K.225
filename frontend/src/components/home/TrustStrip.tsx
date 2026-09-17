import React from 'react';
import { Gift, Megaphone, Landmark, Smartphone } from 'lucide-react';

const ITEMS = [
  { icon: Gift, value: 'Gratuit', label: 'pour déclarer une perte' },
  { icon: Megaphone, value: '100 FCFA', label: 'pour publier une découverte' },
  { icon: Landmark, value: 'Commissariat', label: 'lieu unique de remise' },
  { icon: Smartphone, value: 'Mobile Money', label: 'Wave · Orange Money · MTN MoMo' },
];

export default function TrustStrip() {
  return (
    <section className="bg-white border-y border-slate-200" aria-label="Nos engagements">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <ul className="grid grid-cols-2 lg:grid-cols-4 divide-slate-200 lg:divide-x">
          {ITEMS.map(({ icon: Icon, value, label }) => (
            <li key={value} className="flex items-center gap-3 py-5 lg:px-6 first:lg:pl-0">
              <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 leading-tight">{value}</p>
                <p className="text-xs text-slate-600 leading-snug">{label}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
