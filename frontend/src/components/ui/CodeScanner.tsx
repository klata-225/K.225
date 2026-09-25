import React, { useEffect, useRef, useState } from 'react';
import { ScanLine, X } from 'lucide-react';

interface CodeScannerProps {
  /** Code lu (texte du QR) */
  onScan: (value: string) => void;
  onClose: () => void;
}

/** API du navigateur (Chrome Android, Edge) : pas de bibliothèque à charger */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorInstance {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetectorInstance;
  }
}

export const scannerDisponible = () => typeof window !== 'undefined' && 'BarcodeDetector' in window;

/** Lecture d'un QR code avec la caméra du poste ou du téléphone. */
export default function CodeScanner({ onScan, onClose }: CodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: number | undefined;

    const start = async () => {
      if (!window.BarcodeDetector) {
        setError("Ce navigateur ne sait pas lire les QR codes. Saisissez le code à la main.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      } catch {
        setError("La caméra n'est pas accessible. Autorisez-la ou saisissez le code à la main.");
        return;
      }
      const video = videoRef.current;
      if (!video || stopped) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (stopped) return;
        try {
          const codes = await detector.detect(video);
          if (codes[0]?.rawValue) {
            onScan(codes[0].rawValue);
            return;
          }
        } catch {
          // Image pas encore prête : on réessaie
        }
        timer = window.setTimeout(tick, 250);
      };
      void tick();
    };
    void start();

    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [onScan]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/90 flex flex-col items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Scanner un code">
      <div className="w-full max-w-sm space-y-4 text-center">
        <p className="flex items-center justify-center gap-2 text-white font-medium">
          <ScanLine className="w-5 h-5" aria-hidden="true" />
          Présentez le QR code devant la caméra
        </p>
        {error ? (
          <p className="p-4 bg-white rounded-2xl text-slate-800">{error}</p>
        ) : (
          <video ref={videoRef} className="w-full aspect-square object-cover rounded-2xl bg-black" muted playsInline />
        )}
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-white text-slate-900 font-medium cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          Fermer
        </button>
      </div>
    </div>
  );
}
