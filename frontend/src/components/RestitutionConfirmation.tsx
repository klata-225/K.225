import React from 'react';
import { motion } from 'motion/react';
import { 
  Check, 
  Calendar, 
  ShieldAlert, 
  FileCheck, 
  ArrowLeft,
  Stamp,
  Printer
} from 'lucide-react';
import { LogoMark } from './ui/Logo';

interface RestitutionConfirmationProps {
  docName: string;
  dateRestitution: string;
  onClose?: () => void;
}

export default function RestitutionConfirmation({ 
  docName, 
  dateRestitution, 
  onClose 
}: RestitutionConfirmationProps) {
  
  const handlePrintReceipt = () => {
    window.print();
  };

  return (
    <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm text-left">
      {/* Header */}
      <div className="p-6 bg-slate-900 border-b border-slate-800 text-white flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <FileCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold text-emerald-400">
              Procès-Verbal Numérique (PV)
            </span>
          </div>
          <h3 className="text-lg font-black tracking-tight">
            Restitution Clôturée
          </h3>
          <p className="text-xs text-slate-400 font-medium">
            Certificat numérique officiel de restitution de pièce administrative consignée en Côte d'Ivoire.
          </p>
        </div>
        <LogoMark className="w-9 h-9 shrink-0 ml-4" primary="#FFFFFF" accent="#EE7D4A" title="KLATA" />
      </div>

      <div className="p-6 space-y-6">
        {/* Check émeraude hautement stylisé et animé */}
        <div className="flex flex-col items-center justify-center text-center space-y-3 py-4">
          <motion.div 
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ 
              type: "spring",
              stiffness: 260,
              damping: 20,
              delay: 0.1 
            }}
            className="w-16 h-16 bg-emerald-50 border border-emerald-100 rounded-full flex items-center justify-center relative shadow-inner"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.3, duration: 0.2 }}
            >
              <Check className="w-8 h-8 text-emerald-600" />
            </motion.div>
            
            {/* Pulsing visual halo */}
            <span className="absolute inset-0 rounded-full border-4 border-emerald-500/20 animate-ping pointer-events-none" />
          </motion.div>

          <div className="space-y-1">
            <h4 className="text-lg font-black text-slate-900 tracking-tight">
              Restitution Enregistrée avec Succès !
            </h4>
            <p className="text-xs text-slate-500 font-semibold max-w-sm">
              L'échange physique a été officiellement clôturé et le dossier archivé numériquement dans la base Klata.
            </p>
          </div>
        </div>

        {/* Certificat de Restitution / Détails */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4 relative overflow-hidden"
        >
          {/* Filigrane discret de timbre de l'État */}
          <div className="absolute right-4 bottom-4 opacity-5 pointer-events-none">
            <Stamp className="w-24 h-24 text-slate-900" />
          </div>

          <div className="space-y-1 border-b border-slate-200 pb-3">
            <span className="text-[10px] uppercase font-mono tracking-widest font-bold text-indigo-600">
              RÉCAPITULATIF DU DOSSIER
            </span>
            <p className="text-xs text-slate-500 font-semibold">
              Ce certificat numérique atteste de la remise en main propre de la pièce ci-dessous.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
            <div className="space-y-0.5">
              <span className="text-slate-400 font-bold block uppercase text-[10px]">Document Restitué</span>
              <strong className="text-slate-800 font-sans font-extrabold text-xs">{docName}</strong>
            </div>

            <div className="space-y-0.5">
              <span className="text-slate-400 font-bold block uppercase text-[10px]">Statut</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-mono font-bold uppercase rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                Dossier Restitué & Clôturé
              </span>
            </div>

            <div className="space-y-0.5 md:col-span-2">
              <span className="text-slate-400 font-bold block uppercase text-[10px]">Horodatage de Clôture</span>
              <div className="flex items-center gap-1.5 text-slate-700 font-semibold font-mono">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>{dateRestitution}</span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Note légale de décharge */}
        <div className="p-3.5 bg-slate-900 border border-slate-800 text-slate-300 rounded-xl text-xs flex items-start gap-3 leading-relaxed">
          <ShieldAlert className="w-4.5 h-4.5 text-indigo-400 shrink-0 mt-0.5" />
          <p className="font-medium text-slate-400">
            Par cette confirmation cryptographique de retrait, l'usager reconnaît avoir reçu l'intégralité physique du document administratif enregistré et décharge l'administration et le trouveur de toute responsabilité ultérieure.
          </p>
        </div>

        {/* Boutons d'action */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            onClick={handlePrintReceipt}
            className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black rounded-xl transition-all border border-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Imprimer le récépissé de décharge</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-indigo-100"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retourner au guichet</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
