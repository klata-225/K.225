import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeftRight, 
  Lock, 
  Unlock, 
  Copy, 
  Search, 
  Award, 
  X, 
  CheckCircle2 
} from 'lucide-react';
import { Demande } from '../types';
import { DOCUMENT_CONFIGS } from '../data';

interface TransactionHistoryProps {
  demandes: Demande[];
  billingOperator?: string;
  billingPhone?: string;
  role?: 'INVENTEUR' | 'PERDANT';
}

export default function TransactionHistory({
  demandes,
  billingOperator = 'wave',
  billingPhone = '',
  role = 'INVENTEUR'
}: TransactionHistoryProps) {
  const [transactionFilter, setTransactionFilter] = useState<'all' | 'escrow' | 'released'>('all');
  const [transactionSearch, setTransactionSearch] = useState('');
  const [copiedTxnId, setCopiedTxnId] = useState<string | null>(null);
  const [selectedTxn, setSelectedTxn] = useState<any | null>(null);

  const mockTransactions = [
    {
      id: 'txn-mock-1',
      reference: 'TXN-5092-KT',
      documentName: 'Passeport biométrique',
      ownerName: 'Kassi Amoin Carine',
      rewardAmount: 15000,
      inventorShare: 13500,
      serviceFee: 1500,
      status: 'Released' as const,
      paymentMethod: 'Wave CI',
      date: '04/07/2026 à 14:32'
    },
    {
      id: 'txn-mock-2',
      reference: 'TXN-1049-KT',
      documentName: "Carte Nationale d'Identité (CNI)",
      ownerName: 'Coulibaly Fatoumata',
      rewardAmount: 3500,
      inventorShare: 3150,
      serviceFee: 350,
      status: 'Released' as const,
      paymentMethod: 'Orange Money (CI)',
      date: '01/07/2026 à 09:15'
    }
  ];

  const dynamicTransactions = demandes
    .filter(d => d.status === 'accepted' && (role === 'INVENTEUR' ? true : d.isPaid))
    .map(d => {
      const docConfig = DOCUMENT_CONFIGS.find(c => 
        d.docName.toLowerCase().includes(c.id) || 
        c.name.toLowerCase().includes(d.docName.toLowerCase())
      );
      const totalReward = docConfig ? docConfig.rewardAmount : 10000;
      const inventorShare = d.inventeurPaidAmount || Math.floor(totalReward * 0.9);
      const serviceFee = d.klataFeeAmount || Math.floor(totalReward * 0.1);

      const code = d.inventeurCode || d.depositCode;
      const paymentMethodVal = d.isReleased 
        ? (billingOperator === 'wave' ? 'Wave CI' : billingOperator === 'orange' ? 'Orange Money (CI)' : billingOperator === 'mtn' ? 'MTN MoMo (CI)' : 'Carte Bancaire') 
        : d.isPaid 
          ? 'Mobile Money' 
          : 'En attente';

      return {
        id: `txn-dyn-${d.id}`,
        reference: code ? `TXN-${code.replace('DEP-', '').replace('-KT', '')}-KT` : `TXN-${d.id.toUpperCase().replace('-', '')}-KT`,
        documentName: d.docName,
        ownerName: d.ownerName,
        rewardAmount: totalReward,
        inventorShare: inventorShare,
        serviceFee: serviceFee,
        status: d.isReleased ? ('Released' as const) : d.isPaid ? ('InEscrow' as const) : ('Pending' as any),
        paymentMethod: paymentMethodVal,
        date: d.releasedAt || d.date
      };
    });

  const allTransactions = [...dynamicTransactions, ...mockTransactions];

  const pendingEscrowAmount = allTransactions
    .filter(t => t.status === 'InEscrow')
    .reduce((sum, t) => sum + (role === 'INVENTEUR' ? t.inventorShare : t.rewardAmount), 0);

  const handleCopyTxnId = (reference: string) => {
    navigator.clipboard.writeText(reference);
    setCopiedTxnId(reference);
    setTimeout(() => setCopiedTxnId(null), 2000);
  };

  const filteredTransactions = allTransactions.filter(txn => {
    const matchesFilter = 
      transactionFilter === 'all' ||
      (transactionFilter === 'escrow' && txn.status === 'InEscrow') ||
      (transactionFilter === 'released' && txn.status === 'Released');
      
    const matchesSearch = 
      txn.ownerName.toLowerCase().includes(transactionSearch.toLowerCase()) ||
      txn.documentName.toLowerCase().includes(transactionSearch.toLowerCase()) ||
      txn.reference.toLowerCase().includes(transactionSearch.toLowerCase());
      
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden" id="transaction-history-section">
      {/* Header */}
      <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="text-left space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <ArrowLeftRight className="w-5 h-5" />
            </span>
            <h3 className="text-lg font-extrabold text-slate-800">
              {role === 'INVENTEUR' ? "Historique des transactions & récompenses" : "Historique des transactions & séquestres"}
            </h3>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
            {role === 'INVENTEUR' 
              ? "Suivez l'état de vos fonds en temps réel. Le système de séquestre (escrow) Klata conserve la récompense en lieu sûr jusqu'à la restitution physique de la pièce d'identité."
              : "Suivez l'état de vos paiements de récompenses. Le système de séquestre sécurisé Klata conserve vos fonds en lieu sûr jusqu'à la restitution de votre pièce d'identité en commissariat."
            }
          </p>
        </div>
        <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200/50 text-[10px] font-black rounded-full uppercase tracking-wider shadow-sm">
          <Lock className="w-3 h-3 text-emerald-600" />
          Klata-Secure Escrow
        </span>
      </div>

      {/* Filters and Search Bar */}
      <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row gap-4 justify-between items-center bg-white">
        {/* Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/60 w-full md:w-auto self-stretch md:self-auto gap-1">
          <button
            onClick={() => setTransactionFilter('all')}
            className={`flex-grow md:flex-initial py-2 px-4 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              transactionFilter === 'all'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Toutes ({allTransactions.length})
          </button>
          <button
            onClick={() => setTransactionFilter('escrow')}
            className={`flex-grow md:flex-initial py-2 px-4 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              transactionFilter === 'escrow'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>{role === 'INVENTEUR' ? 'En séquestre' : 'Consignées'}</span>
            {pendingEscrowAmount > 0 && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
            )}
          </button>
          <button
            onClick={() => setTransactionFilter('released')}
            className={`flex-grow md:flex-initial py-2 px-4 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              transactionFilter === 'released'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {role === 'INVENTEUR' ? 'Libérées' : 'Restituées'} ({allTransactions.filter(t => t.status === 'Released').length})
          </button>
        </div>

        {/* Search Field */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={transactionSearch}
            onChange={(e) => setTransactionSearch(e.target.value)}
            placeholder="Rechercher par titulaire, document, ref..."
            className="w-full pl-9 pr-4 py-2.5 bg-slate-50 hover:bg-slate-100/50 border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all font-medium"
          />
          {transactionSearch && (
            <button 
              onClick={() => setTransactionSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-extrabold text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Transactions Table/Cards List */}
      {filteredTransactions.length === 0 ? (
        <div className="p-12 text-center bg-white space-y-4">
          <div className="mx-auto w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center">
            <Search className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-slate-700">Aucune transaction trouvée</h4>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {transactionSearch 
                ? "Ajustez vos termes de recherche ou réinitialisez les filtres pour afficher l'historique complet." 
                : "Aucune transaction de cette catégorie n'a été enregistrée pour le moment."}
            </p>
          </div>
          {transactionSearch && (
            <button
              onClick={() => {
                setTransactionSearch('');
                setTransactionFilter('all');
              }}
              className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto bg-white">
          {/* Desktop Table View */}
          <table className="w-full text-left border-collapse hidden lg:table">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-4 px-6">ID Transaction</th>
                <th className="py-4 px-6">Date</th>
                <th className="py-4 px-6">Document & Titulaire</th>
                <th className="py-4 px-6 text-right">Récompense</th>
                <th className="py-4 px-6 text-right">Frais</th>
                <th className="py-4 px-6 text-right">{role === 'INVENTEUR' ? "Net Reçu" : "Total Consigné"}</th>
                <th className="py-4 px-6 text-center">Canal</th>
                <th className="py-4 px-6 text-center">Statut séquestre</th>
                <th className="py-4 px-6 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-600">
              {filteredTransactions.map(txn => (
                <tr key={txn.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="py-4 px-6 font-mono text-[11px] font-bold text-slate-700">
                    <div className="flex items-center gap-1.5">
                      <span>{txn.reference}</span>
                      <button
                        onClick={() => handleCopyTxnId(txn.reference)}
                        className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-600 rounded transition-colors"
                        title="Copier la référence"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {copiedTxnId === txn.reference && (
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded animate-fade-in">
                          Copié !
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-4 px-6 font-medium text-slate-500 whitespace-nowrap">
                    {txn.date.split(' à ')[0]}
                  </td>
                  <td className="py-4 px-6">
                    <div className="space-y-0.5 text-left">
                      <strong className="text-slate-800 font-bold block">{txn.documentName}</strong>
                      <span className="text-slate-500 text-[11px]">Titulaire : <span className="font-semibold text-slate-700">{txn.ownerName}</span></span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-right font-mono font-bold text-slate-500 whitespace-nowrap">
                    {txn.rewardAmount.toLocaleString('fr-FR')} F
                  </td>
                  <td className="py-4 px-6 text-right font-mono font-bold text-slate-400 whitespace-nowrap">
                    {role === 'INVENTEUR' ? `-${txn.serviceFee.toLocaleString('fr-FR')} F` : "0 F (Inclus)"}
                  </td>
                  <td className={`py-4 px-6 text-right font-mono font-extrabold whitespace-nowrap ${role === 'INVENTEUR' ? 'text-emerald-600' : 'text-indigo-600'}`}>
                    {role === 'INVENTEUR' 
                      ? `+${txn.inventorShare.toLocaleString('fr-FR')} FCFA`
                      : `-${txn.rewardAmount.toLocaleString('fr-FR')} FCFA`
                    }
                  </td>
                  <td className="py-4 px-6 text-center whitespace-nowrap">
                    {txn.status === 'Released' || txn.status === 'InEscrow' ? (
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                        {txn.paymentMethod || "Mobile Money"}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic font-medium">—</span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-center whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full ${
                      txn.status === 'Released'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                        : 'bg-amber-50 text-amber-800 border border-amber-100 animate-pulse'
                    }`}>
                      {txn.status === 'Released' ? (
                        <>
                          <Unlock className="w-3 h-3 text-emerald-600" />
                          {role === 'INVENTEUR' ? "Fonds Libérés" : "Restitution Validée"}
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-amber-500" />
                          Séquestre Actif
                        </>
                      )}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-center">
                    <button
                      onClick={() => setSelectedTxn(txn)}
                      className="p-1 px-2.5 bg-slate-50 hover:bg-indigo-50 text-indigo-600 font-bold text-[11px] rounded-lg border border-slate-200 hover:border-indigo-200 transition-all cursor-pointer"
                    >
                      Reçu
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Mobile Cards View */}
          <div className="grid grid-cols-1 gap-4 p-4 lg:hidden">
            {filteredTransactions.map(txn => (
              <div key={txn.id} className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-3.5 text-left">
                <div className="flex justify-between items-start">
                  <div className="space-y-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">ID Transaction</span>
                    <div className="flex items-center gap-1">
                      <strong className="text-xs font-mono font-bold text-slate-700">{txn.reference}</strong>
                      <button 
                        onClick={() => handleCopyTxnId(txn.reference)}
                        className="p-1 hover:bg-slate-100 text-slate-400 hover:text-indigo-600 rounded"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full ${
                    txn.status === 'Released'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-100'
                      : 'bg-amber-50 text-amber-800 border border-amber-100'
                  }`}>
                    {txn.status === 'Released' ? 'Libéré' : 'Séquestre'}
                  </span>
                </div>

                <div className="space-y-1 border-t border-slate-100 pt-2">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">Document</span>
                  <strong className="text-xs text-slate-800 block">{txn.documentName}</strong>
                  <span className="text-[11px] text-slate-500 block">Titulaire : <span className="font-semibold text-slate-700">{txn.ownerName}</span></span>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-center">
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">Récompense</span>
                    <span className="text-xs font-mono font-bold text-slate-600">{txn.rewardAmount} F</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-bold text-slate-400 block uppercase">Frais</span>
                    <span className="text-xs font-mono font-bold text-slate-400">{role === 'INVENTEUR' ? `-${txn.serviceFee} F` : "0 F"}</span>
                  </div>
                  <div>
                    <span className={`text-[9px] font-bold block uppercase ${role === 'INVENTEUR' ? 'text-emerald-600' : 'text-indigo-600'}`}>
                      {role === 'INVENTEUR' ? "Net Reçu" : "Total Débité"}
                    </span>
                    <strong className={`text-xs font-mono font-extrabold block ${role === 'INVENTEUR' ? 'text-emerald-600' : 'text-indigo-600'}`}>
                      {role === 'INVENTEUR' ? `+${txn.inventorShare} F` : `-${txn.rewardAmount} F`}
                    </strong>
                  </div>
                </div>

                <div className="flex justify-between items-center border-t border-slate-100 pt-2 text-[11px]">
                  <span className="text-slate-400 font-medium">{txn.date}</span>
                  <button
                    onClick={() => setSelectedTxn(txn)}
                    className="px-3 py-1.5 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-indigo-600 font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    Détails du reçu
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Detail Receipt Modal */}
      <AnimatePresence>
        {selectedTxn && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex justify-center items-start sm:items-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100 flex flex-col text-left my-auto"
            >
              {/* Receipt Header */}
              <div className="p-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-600" />
                  <strong className="text-slate-800 font-bold text-sm">Ticket de transaction Klata</strong>
                </div>
                <button
                  onClick={() => setSelectedTxn(null)}
                  className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Receipt Body */}
              <div className="p-6 space-y-6">
                {/* Visual Seal of Approval */}
                <div className="text-center space-y-2">
                  <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 shadow-sm">
                    {selectedTxn.status === 'Released' ? (
                      <CheckCircle2 className="w-8 h-8" />
                    ) : (
                      <Lock className="w-8 h-8 text-amber-500" />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="font-extrabold text-slate-800 text-base">
                      {selectedTxn.status === 'Released' 
                        ? (role === 'INVENTEUR' ? 'Restitution Réussie' : 'Restitution Validée')
                        : 'Récompense en Séquestre'
                      }
                    </h4>
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">
                      Ref: {selectedTxn.reference}
                    </p>
                  </div>
                </div>

                {/* Dashed divider */}
                <div className="border-t border-dashed border-slate-200 my-2 relative">
                  <div className="absolute -left-8 -top-2 w-4 h-4 bg-slate-950/20 rounded-full"></div>
                  <div className="absolute -right-8 -top-2 w-4 h-4 bg-slate-950/20 rounded-full"></div>
                </div>

                {/* Receipt Details List */}
                <div className="space-y-3.5 text-xs text-slate-600 font-semibold">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Date & Heure</span>
                    <span className="text-slate-800">{selectedTxn.date}</span>
                  </div>
                  <div className="flex justify-between items-start">
                    <span className="text-slate-400">Document retrouvé</span>
                    <span className="text-slate-800 font-bold text-right max-w-[200px]">{selectedTxn.documentName}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Titulaire</span>
                    <span className="text-slate-800">{selectedTxn.ownerName}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">
                      {role === 'INVENTEUR' ? "Compte Réception (Virement)" : "Compte de Débit (Mobile Money)"}
                    </span>
                    <span className="text-slate-800 font-mono">
                      {selectedTxn.status === 'Released' || selectedTxn.status === 'InEscrow' ? (
                        <span className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold">
                          {selectedTxn.paymentMethod} {billingPhone ? `(${billingPhone})` : ''}
                        </span>
                      ) : (
                        <span className="text-amber-600 bg-amber-50 px-2 py-0.5 rounded text-[10px] font-bold">
                          Séquestre temporaire Klata
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Statut Financier</span>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      selectedTxn.status === 'Released' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {selectedTxn.status === 'Released' ? 'FONDS LIBÉRÉS' : 'BLOQUÉ EN SÉQUESTRE'}
                    </span>
                  </div>
                </div>

                {/* Detailed Breakdown Card */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Récapitulatif Financier</span>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Récompense globale du propriétaire :</span>
                      <span className="font-mono text-slate-800 font-bold">{selectedTxn.rewardAmount.toLocaleString('fr-FR')} F</span>
                    </div>
                    {role === 'INVENTEUR' ? (
                      <>
                        <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                          <span className="text-slate-500">Frais de Service Klata (10%) :</span>
                          <span className="font-mono text-slate-400 font-bold">-{selectedTxn.serviceFee.toLocaleString('fr-FR')} F</span>
                        </div>
                        <div className="flex justify-between items-center pt-1">
                          <span className="text-indigo-900 font-extrabold">Net transféré à l'inventeur (90%) :</span>
                          <strong className="font-mono text-emerald-600 font-black text-sm">+{selectedTxn.inventorShare.toLocaleString('fr-FR')} FCFA</strong>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                          <span className="text-slate-500">Frais de Service Klata :</span>
                          <span className="font-mono text-emerald-600 font-bold">0 F (Gratuit)</span>
                        </div>
                        <div className="flex justify-between items-center pt-1">
                          <span className="text-indigo-900 font-extrabold">Total débité de votre compte :</span>
                          <strong className="font-mono text-rose-600 font-black text-sm">-{selectedTxn.rewardAmount.toLocaleString('fr-FR')} FCFA</strong>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Security and helpful footer text inside modal */}
                <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-[10px] text-indigo-800 leading-relaxed font-semibold">
                  {role === 'INVENTEUR' 
                    ? "Ce virement a été certifié par l'officier de garde du commissariat de police partenaire lors de la validation physique du code de dépôt."
                    : "Ce paiement est consigné en toute sécurité sous séquestre. Les fonds ne seront libérés à l'inventeur qu'après votre validation physique ou la confirmation de récupération par l'officier de police."
                  }
                </div>
              </div>

              {/* Receipt Footer Buttons */}
              <div className="p-5 border-t border-slate-100 bg-slate-50 flex gap-3">
                <button
                  onClick={() => {
                    alert("Téléchargement du reçu PDF démarré ! (Simulation)");
                  }}
                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  Télécharger le reçu (PDF)
                </button>
                <button
                  onClick={() => setSelectedTxn(null)}
                  className="py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-600 text-xs font-bold rounded-xl border border-slate-200 transition-all cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
