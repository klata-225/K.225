import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ScanLine, X, AlertCircle } from 'lucide-react';
import jsQR from 'jsqr';

interface QrScannerProps {
  /** Code lu dans le QR présenté par le citoyen */
  onScanned: (code: string) => void;
  label?: string;
}

/** Certains navigateurs savent lire les codes nativement, c'est plus rapide. */
const nativeDetector = () => {
  const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (source: CanvasImageSource) => Promise<{ rawValue?: string }[]> } }).BarcodeDetector;
  if (!Detector) return null;
  try {
    return new Detector({ formats: ['qr_code'] });
  } catch {
    return null;
  }
};

/**
 * Lecture du QR présenté par le citoyen, avec la caméra du poste.
 * Lecture native si le navigateur la propose, sinon décodage local (jsQR).
 * Sans caméra, l'agent saisit le code à la main comme avant.
 */
export default function QrScanner({ onScanned, label = 'Scanner le QR du citoyen' }: QrScannerProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stop = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  };

  const close = () => {
    stop();
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let timer: number | undefined;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (cancelled) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setError('Caméra indisponible. Saisissez le code à la main.');
        return;
      }

      const detector = nativeDetector();

      const readFrame = async (): Promise<string | null> => {
        const video = videoRef.current;
        if (!video || video.videoWidth === 0) return null;

        if (detector) {
          const codes = await detector.detect(video);
          return codes?.[0]?.rawValue?.trim() || null;
        }

        const canvas = canvasRef.current ?? document.createElement('canvas');
        canvasRef.current = canvas;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return null;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(image.data, image.width, image.height)?.data?.trim() || null;
      };

      const tick = async () => {
        if (cancelled) return;
        try {
          const value = await readFrame();
          if (value) {
            onScanned(value.toUpperCase());
            close();
            return;
          }
        } catch {
          // image illisible : on retente au passage suivant
        }
        timer = window.setTimeout(tick, 350);
      };

      tick();
    };

    start();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      stop();
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
        id="open-qr-scanner"
        className="inline-flex items-center justify-center gap-2.5 w-full min-h-12 border border-slate-300 text-slate-800 rounded-2xl font-semibold cursor-pointer hover:bg-slate-50 transition-colors"
      >
        <ScanLine className="w-5 h-5 shrink-0" aria-hidden="true" />
        {label}
      </button>

      {createPortal(
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={close}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Lecture du QR"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-sm bg-white rounded-3xl p-5 text-center"
              id="qr-scanner-dialog"
            >
              <p className="text-slate-700">Placez le QR du citoyen devant la caméra.</p>

              {error ? (
                <p className="mt-4 flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-sm text-left" role="alert">
                  <AlertCircle className="w-5 h-5 shrink-0 text-amber-600" aria-hidden="true" />
                  {error}
                </p>
              ) : (
                <div className="mt-4 aspect-square w-full overflow-hidden rounded-2xl bg-slate-900">
                  <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
                </div>
              )}

              <button
                type="button"
                onClick={close}
                className="mt-5 inline-flex items-center justify-center gap-2 w-full min-h-12 bg-slate-100 text-slate-800 rounded-2xl font-semibold cursor-pointer"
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
