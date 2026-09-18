import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, X } from 'lucide-react';

interface RetrievalQrProps {
  /** Code à faire scanner au guichet */
  code: string;
  /** Poste où se présenter, affiché sous le code */
  station?: string;
  /** Texte du bouton */
  label?: string;
}

/**
 * Le citoyen fait scanner ce code au commissariat.
 * Le QR est dessiné localement : il s'affiche même sans réseau.
 */
export default function RetrievalQr({ code, station, label = 'Montrer le QR au guichet' }: RetrievalQrProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        id="show-retrieval-qr"
        className="inline-flex items-center gap-2.5 min-h-12 px-4 bg-slate-900 text-white rounded-2xl font-semibold cursor-pointer active:scale-[0.99] transition-transform"
      >
        <QrCode className="w-5 h-5 shrink-0" aria-hidden="true" />
        {label}
      </button>

      {createPortal(
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Code à faire scanner"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-sm bg-white rounded-3xl p-6 text-center"
              id="retrieval-qr-dialog"
            >
              <p className="text-slate-600">Faites scanner ce code au guichet.</p>

              <div className="mt-5 flex justify-center">
                <QRCodeSVG value={code} size={232} level="M" marginSize={2} title={`Code ${code}`} />
              </div>

              <p className="mt-5 font-mono text-3xl font-semibold tracking-[0.12em] text-slate-900 select-all">{code}</p>
              {station && <p className="mt-1 text-sm text-slate-600">{station}</p>}

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="mt-6 inline-flex items-center justify-center gap-2 w-full min-h-12 bg-slate-100 text-slate-800 rounded-2xl font-semibold cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                Fermer
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
        document.body
      )}
    </>
  );
}
