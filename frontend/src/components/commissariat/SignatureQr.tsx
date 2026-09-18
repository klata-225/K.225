import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

interface SignatureQrProps {
  /** Jeton signé par le citoyen en scannant le code */
  token: string;
  /** Ce que le citoyen signe : dépôt ou remise */
  caption: string;
}

/**
 * Code affiché par le poste : le citoyen le scanne avec son téléphone pour signer.
 * Le QR est dessiné localement, il s'affiche même sans réseau.
 */
export default function SignatureQr({ token, caption }: SignatureQrProps) {
  return (
    <div className="text-center" id="signature-qr">
      <div className="inline-block p-4 bg-white border border-slate-200 rounded-2xl">
        <QRCodeSVG value={token} size={176} level="M" marginSize={1} title="Code à scanner" />
      </div>
      <p className="mt-3 text-sm text-slate-600">{caption}</p>
      <p className="mt-1 font-mono text-xs text-slate-400 select-all">{token}</p>
    </div>
  );
}
