import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DOCUMENT_CONFIGS, POPULAR_CITIES } from '../data';
import { User, DeclarationPerte, DeclarationDecouverte } from '../types';
import { ShieldAlert, ShieldCheck, FileText, Calendar, MapPin, Upload, FileCheck, HelpCircle, Check, DollarSign, IdCard, Award, CreditCard } from 'lucide-react';

interface DeclarationFormProps {
  currentUser: User | null;
  onTriggerAuth: (role: 'PERDANT' | 'INVENTEUR') => void;
  onAddLossDeclaration: (declaration: Omit<DeclarationPerte, 'id' | 'userId' | 'createdAt' | 'status'>) => void;
  onAddFoundDeclaration: (declaration: Omit<DeclarationDecouverte, 'id' | 'userId' | 'createdAt' | 'status' | 'isFeePaid'>) => void;
}

interface DocDataEntry {
  ownerName: string;
  documentNumber: string;
  birthDate?: string;
  birthPlace?: string;
  extraField1?: string;
  inputMode?: 'photo' | 'manual';
  filePreviewRecto?: string | null;
  filePreviewVerso?: string | null;
}

const DOC_FIELDS_CONFIG: Record<string, {
  name: string;
  fields: {
    key: keyof DocDataEntry;
    label: string;
    placeholder: string;
    type: 'text' | 'date';
    required?: boolean;
    helperText?: string;
  }[]
}> = {
  cni: {
    name: "Carte Nationale d'Identité (CNI)",
    fields: [
      { key: 'ownerName', label: 'Nom complet sur la CNI', placeholder: 'Nom complet EXACT', type: 'text', required: true },
      { key: 'documentNumber', label: 'Numéro de CNI', placeholder: 'ex: C01234567890', type: 'text' },
      { key: 'birthDate', label: 'Date de Naissance', placeholder: '', type: 'date', required: true },
      { key: 'birthPlace', label: 'Lieu de Naissance', placeholder: 'ex: Bouaké', type: 'text', required: true },
    ]
  },
  passport: {
    name: "Passeport",
    fields: [
      { key: 'ownerName', label: 'Nom complet sur le passeport', placeholder: 'Nom complet EXACT', type: 'text', required: true },
      { key: 'documentNumber', label: 'Numéro de Passeport', placeholder: 'ex: 12AA34567', type: 'text' },
      { key: 'extraField1', label: 'Pays émetteur / Nationalité', placeholder: 'ex: Côte d\'Ivoire', type: 'text' },
    ]
  },
  license: {
    name: "Permis de Conduire",
    fields: [
      { key: 'ownerName', label: 'Nom complet sur le permis', placeholder: 'Nom complet EXACT', type: 'text', required: true },
      { key: 'documentNumber', label: 'Numéro de Permis', placeholder: 'ex: 12/34567/89', type: 'text' },
      { key: 'extraField1', label: 'Catégorie de Permis (ex: A, B, C)', placeholder: 'ex: B', type: 'text' },
    ]
  },
  'bank-card': {
    name: "Carte Bancaire",
    fields: [
      { key: 'ownerName', label: 'Nom inscrit sur la carte', placeholder: 'ex: JEAN-PIERRE KOUAME', type: 'text', required: true },
      { key: 'documentNumber', label: '4 derniers chiffres de la carte', placeholder: 'ex: 4321', type: 'text' },
      { key: 'extraField1', label: 'Banque émettrice', placeholder: 'ex: SGCI, ECOBANK, SIB', type: 'text' },
    ]
  }
};

export default function DeclarationForm({
  currentUser,
  onTriggerAuth,
  onAddLossDeclaration,
  onAddFoundDeclaration,
}: DeclarationFormProps) {
  const isPerdant = currentUser?.role === 'PERDANT';
  const isInventeur = currentUser?.role === 'INVENTEUR';

  const [formType, setFormType] = useState<'PERDANT' | 'INVENTEUR'>(() => {
    if (isPerdant) return 'PERDANT';
    if (isInventeur) return 'INVENTEUR';
    return 'PERDANT';
  });

  React.useEffect(() => {
    if (isPerdant) {
      setFormType('PERDANT');
    } else if (isInventeur) {
      setFormType('INVENTEUR');
    }
  }, [isPerdant, isInventeur]);

  const [documentTypeId, setDocumentTypeId] = useState('cni');
  const [selectedDocumentTypeIds, setSelectedDocumentTypeIds] = useState<string[]>(['cni']);

  // Dedicated dynamic data per document type for Perdant
  const [docsData, setDocsData] = useState<Record<string, DocDataEntry>>({
    cni: { ownerName: '', documentNumber: '', birthDate: '', birthPlace: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
    passport: { ownerName: '', documentNumber: '', extraField1: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
    license: { ownerName: '', documentNumber: '', extraField1: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
    'bank-card': { ownerName: '', documentNumber: '', extraField1: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
  });

  const updateDocField = (docId: string, field: keyof DocDataEntry, value: string) => {
    setDocsData(prev => ({
      ...prev,
      [docId]: {
        ...prev[docId],
        [field]: value
      }
    }));
  };

  const applyFirstNameToAll = () => {
    const firstDocId = selectedDocumentTypeIds[0];
    if (!firstDocId) return;
    const firstName = docsData[firstDocId]?.ownerName || '';
    if (!firstName) return;

    setDocsData(prev => {
      const updated = { ...prev };
      selectedDocumentTypeIds.forEach(id => {
        updated[id] = {
          ...updated[id],
          ownerName: firstName
        };
      });
      return updated;
    });
  };

  const getDocIcon = (iconName: string) => {
    switch (iconName) {
      case 'IdCard': return <IdCard className="w-5 h-5 shrink-0" />;
      case 'FileText': return <FileText className="w-5 h-5 shrink-0" />;
      case 'Award': return <Award className="w-5 h-5 shrink-0" />;
      case 'CreditCard': return <CreditCard className="w-5 h-5 shrink-0" />;
      default: return <FileText className="w-5 h-5 shrink-0" />;
    }
  };
  const [ownerName, setOwnerName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [place, setPlace] = useState('');
  const [description, setDescription] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);

  // States for Recto and Verso capture for Inventeur
  const [selectedFileRecto, setSelectedFileRecto] = useState<File | null>(null);
  const [filePreviewRecto, setFilePreviewRecto] = useState<string | null>(null);
  const [selectedFileVerso, setSelectedFileVerso] = useState<File | null>(null);
  const [filePreviewVerso, setFilePreviewVerso] = useState<string | null>(null);

  const [successMessage, setSuccessMessage] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'wave' | 'orange' | 'mtn' | 'card'>('wave');
  const [isPaying, setIsPaying] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFilePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChangeRecto = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFileRecto(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFilePreviewRecto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChangeVerso = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFileVerso(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFilePreviewVerso(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDocFileChange = (docId: string, side: 'recto' | 'verso', e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onloadend = () => {
        const previewUrl = reader.result as string;
        setDocsData(prev => {
          const docData = prev[docId] || { ownerName: '', documentNumber: '' };
          const updatedDoc = {
            ...docData,
            [side === 'recto' ? 'filePreviewRecto' : 'filePreviewVerso']: previewUrl,
          };

          // If BOTH are uploaded, simulate OCR pre-filling
          const hasRecto = side === 'recto' ? !!previewUrl : !!docData.filePreviewRecto;
          const hasVerso = side === 'verso' ? !!previewUrl : !!docData.filePreviewVerso;

          if (hasRecto && hasVerso) {
            const ocr = getSimulatedOcrDetails(docId, "Analyse automatique");
            updatedDoc.ownerName = ocr.name;
            updatedDoc.documentNumber = ocr.number;
            if (docId === 'cni') {
              updatedDoc.birthDate = '1997-09-15';
              updatedDoc.birthPlace = 'Abidjan';
            } else if (docId === 'passport') {
              updatedDoc.extraField1 = "Côte d'Ivoire";
            } else if (docId === 'license') {
              updatedDoc.extraField1 = "B";
            } else if (docId === 'bank-card') {
              updatedDoc.extraField1 = "Ecobank";
            }
          }

          return {
            ...prev,
            [docId]: updatedDoc
          };
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const getSimulatedOcrDetails = (typeId: string, desc: string) => {
    // Try to find a name in the description (e.g. if description mentions a name in quotes or capitals)
    const nameRegex = /(?:nom|mr|mme|mlle|de)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)+)/i;
    const match = desc.match(nameRegex);
    if (match && match[1] && match[1].trim().length > 5) {
      return {
        name: match[1].trim(),
        number: `CI-${Math.floor(100000 + Math.random() * 900000)}`
      };
    }

    // Default to matching names in INITIAL_LOSS_DECLARATIONS for instant matching
    if (typeId === 'cni') {
      return { name: 'Yao Kouassi Stéphane', number: 'C001299200424' };
    }
    if (typeId === 'passport') {
      return { name: 'Aicha Kone', number: 'AA0095842' };
    }
    if (typeId === 'license') {
      return { name: 'Koffi Konan Jean-Pierre', number: 'CI-07-98442' };
    }
    
    return {
      name: 'Awa Coulibaly',
      number: 'B012345678'
    };
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formType === 'INVENTEUR' && !currentUser) {
      onTriggerAuth('INVENTEUR');
      return;
    }

    if (formType === 'INVENTEUR') {
      if (!filePreviewRecto) {
        alert('Veuillez ajouter la photo Recto (Face avant) du document.');
        return;
      }
      if (!filePreviewVerso) {
        alert('Veuillez ajouter la photo Verso (Face arrière) du document.');
        return;
      }
      if (!description.trim()) {
        alert('Veuillez remplir la description du document trouvé.');
        return;
      }
      if (!place.trim()) {
        alert('Veuillez indiquer le lieu de découverte.');
        return;
      }

      // Simulate OCR Extraction
      const ocr = getSimulatedOcrDetails(documentTypeId, description);
      setOwnerName(ocr.name);
      setDocumentNumber(ocr.number);

      // Inventors must pay the 100 FCFA declaration fee first
      setShowPaymentModal(true);
    } else {
      // Losers submit directly
      if (selectedDocumentTypeIds.length === 0) {
        alert('Veuillez sélectionner au moins un type de document.');
        return;
      }

      // Check if photo mode is selected, make sure they have uploaded both photos
      for (const id of selectedDocumentTypeIds) {
        const dData = docsData[id];
        const mode = dData?.inputMode || 'photo';
        if (mode === 'photo') {
          if (!dData?.filePreviewRecto) {
            alert(`Veuillez ajouter la photo Recto pour le document : ${DOCUMENT_CONFIGS.find(d => d.id === id)?.name || id}, ou passez en mode "Saisie manuelle".`);
            return;
          }
          if (!dData?.filePreviewVerso) {
            alert(`Veuillez ajouter la photo Verso pour le document : ${DOCUMENT_CONFIGS.find(d => d.id === id)?.name || id}, ou passez en mode "Saisie manuelle".`);
            return;
          }
        }
      }

      // Check if ownerName is filled for each selected document type
      const missingNameDocs = selectedDocumentTypeIds.filter(id => !docsData[id]?.ownerName?.trim());
      if (missingNameDocs.length > 0) {
        const names = missingNameDocs.map(id => DOCUMENT_CONFIGS.find(d => d.id === id)?.name || id).join(', ');
        alert(`Veuillez renseigner le nom figurant sur le(s) document(s) suivant(s) : ${names}`);
        return;
      }

      // Check if birthDate and birthPlace are filled for CNI
      if (selectedDocumentTypeIds.includes('cni')) {
        const cniData = docsData['cni'];
        if (!cniData?.birthDate?.trim()) {
          alert("Veuillez renseigner la date de naissance pour la CNI.");
          return;
        }
        if (!cniData?.birthPlace?.trim()) {
          alert("Veuillez renseigner le lieu de naissance pour la CNI.");
          return;
        }
      }
      
      // Submit a declaration for each selected document with its specific details
      selectedDocumentTypeIds.forEach((docId) => {
        const dData = docsData[docId] || { ownerName: '', documentNumber: '' };
        
        let finalDescription = description || '';
        if (dData.extraField1) {
          if (docId === 'license') {
            finalDescription = `[Catégorie: ${dData.extraField1}] ${finalDescription}`;
          } else if (docId === 'bank-card') {
            finalDescription = `[Banque: ${dData.extraField1}] ${finalDescription}`;
          } else if (docId === 'passport') {
            finalDescription = `[Nationalité: ${dData.extraField1}] ${finalDescription}`;
          }
        }

        onAddLossDeclaration({
          documentTypeId: docId,
          ownerName: dData.ownerName,
          ownerBirthDate: dData.birthDate || '',
          ownerBirthPlace: dData.birthPlace || '',
          documentNumber: dData.documentNumber,
          lostDate: date,
          lostPlace: place,
          description: finalDescription,
        });
      });

      setSuccessMessage(
        selectedDocumentTypeIds.length > 1
          ? `Vos ${selectedDocumentTypeIds.length} déclarations de perte ont été enregistrées avec succès ! Notre moteur de matching recherche activement. Vous pouvez déclarer d'autres documents perdus ci-dessous sans avoir besoin de vous inscrire.`
          : 'Votre déclaration de perte a été enregistrée avec succès ! Notre moteur de matching recherche activement. Vous pouvez déclarer d\'autres documents perdus ci-dessous sans avoir besoin de vous inscrire.'
      );
      resetForm();
    }
  };

  const handleConfirmFeePayment = () => {
    setIsPaying(true);
    setTimeout(() => {
      setIsPaying(false);
      setShowPaymentModal(false);
      
      const ocrName = ownerName || 'Awa Coulibaly';
      const ocrNumber = documentNumber || 'C001299200424';
      
      onAddFoundDeclaration({
        documentTypeId,
        ownerName: ocrName,
        documentNumber: ocrNumber,
        foundDate: date,
        foundPlace: place,
        photoUrl: filePreviewRecto || undefined,
      });
      setSuccessMessage(`Annonce activée ! Les frais forfaitaires de 100 FCFA ont été réglés. Notre IA de lecture automatique (OCR) a identifié le titulaire sur votre document : "${ocrName}" (Numéro: ${ocrNumber}). Un matching automatique avec nos bases de données de recherche est lancé !`);
      resetForm();
    }, 1500);
  };

  const resetForm = () => {
    setOwnerName('');
    setDocumentNumber('');
    setDescription('');
    setBirthDate('');
    setBirthPlace('');
    setSelectedFile(null);
    setFilePreview(null);
    setSelectedFileRecto(null);
    setFilePreviewRecto(null);
    setSelectedFileVerso(null);
    setFilePreviewVerso(null);
    setSelectedDocumentTypeIds(['cni']);
    setDocsData({
      cni: { ownerName: '', documentNumber: '', birthDate: '', birthPlace: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
      passport: { ownerName: '', documentNumber: '', extraField1: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
      license: { ownerName: '', documentNumber: '', extraField1: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
      'bank-card': { ownerName: '', documentNumber: '', extraField1: '', inputMode: 'photo', filePreviewRecto: null, filePreviewVerso: null },
    });
    // Keep formType and documentTypeId for continuous user action
    setTimeout(() => setSuccessMessage(''), 10000);
  };

  return (
    <section className="py-16 bg-slate-50 border-t border-slate-100" id="declaration-form-section">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        
        {/* Title */}
        <div className="text-center max-w-2xl mx-auto space-y-4 mb-10">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">
            Déclarez un <span className="text-indigo-600">Document égaré</span>
          </h2>
          <p className="text-slate-600 text-sm font-medium">
            Renseignez précisément les informations du document pour déclencher le matching automatique et sécurisé de KLATA.
          </p>
        </div>

        {/* Form Container Card */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xl overflow-hidden">
          
          {/* Header Switcher */}
          {!isPerdant && (
            <div className="flex bg-slate-50 border-b border-slate-100 p-1.5 gap-1">
              <button
                onClick={() => {
                  setFormType('PERDANT');
                  resetForm();
                }}
                className={`flex-1 py-3 sm:py-4 text-center font-bold text-xs sm:text-sm transition-all rounded-2xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  formType === 'PERDANT'
                    ? 'bg-white text-rose-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                id="form-tab-perdant"
              >
                <span className="hidden sm:inline">J'ai perdu un document (Perdant)</span>
                <span className="sm:hidden">J'ai perdu</span>
              </button>
              <button
                onClick={() => {
                  setFormType('INVENTEUR');
                  resetForm();
                }}
                className={`flex-1 py-3 sm:py-4 text-center font-bold text-xs sm:text-sm transition-all rounded-2xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  formType === 'INVENTEUR'
                    ? 'bg-white text-emerald-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                id="form-tab-inventeur"
              >
                <span className="hidden sm:inline">J'ai trouvé un document (Inventeur)</span>
                <span className="sm:hidden">J'ai trouvé</span>
              </button>
            </div>
          )}

          <div className="p-6 sm:p-10">
            {successMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-8 p-4 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-100 flex items-start gap-3 text-sm font-medium"
                id="declaration-success"
              >
                <div className="p-1 bg-emerald-100 text-emerald-700 rounded-lg shrink-0">
                  <Check className="w-5 h-5" />
                </div>
                <div>{successMessage}</div>
              </motion.div>
            )}

            {formType === 'INVENTEUR' && !currentUser ? (
              <div className="py-12 px-6 text-center max-w-md mx-auto space-y-6">
                <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-slate-800">
                    Connexion requise
                  </h3>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    Pour déclarer un document trouvé, garantir la sécurité de la restitution, être contacté par le propriétaire et percevoir votre récompense de manière fiable, veuillez d'abord vous connecter.
                  </p>
                </div>
                <div className="pt-2">
                  <button
                    onClick={() => onTriggerAuth('INVENTEUR')}
                    className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl transition-all shadow-lg shadow-indigo-100 flex items-center justify-center gap-2 cursor-pointer"
                    id="form-inventeur-login-btn"
                  >
                    <span>S'identifier par Téléphone</span>
                  </button>
                </div>
                <p className="text-xs text-slate-400">
                  Connexion instantanée par code OTP gratuit sans création de mot de passe.
                </p>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} className="space-y-6" id="declaration-actual-form">
                {formType === 'PERDANT' && !currentUser && (
                  <div className="p-4 bg-amber-50/70 border border-amber-200/50 rounded-2xl flex items-start gap-3 text-xs text-amber-950 leading-relaxed font-semibold">
                    <div className="p-1 bg-amber-100 text-amber-700 rounded-lg shrink-0">
                      <HelpCircle className="w-4 h-4 text-amber-800" />
                    </div>
                    <div>
                      <span className="font-extrabold uppercase tracking-wide text-amber-800 block mb-0.5">Pas besoin de vous inscrire !</span>
                      Si la recherche de votre pièce d'identité sur la page d'accueil n'a donné aucun résultat, vous pouvez déclarer gratuitement un ou plusieurs documents perdus directement ci-dessous sans créer de compte. Vous serez notifié dès qu'un inventeur le retrouvera.
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                
                {/* Document Type */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    {formType === 'PERDANT' ? "Type(s) de Document perdu(s) (Sélectionnez un ou plusieurs)" : "Type de Document trouvé"}
                  </label>
                  {formType === 'PERDANT' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" id="form-doc-type-multiple">
                      {DOCUMENT_CONFIGS.map((doc) => {
                        const isSelected = selectedDocumentTypeIds.includes(doc.id);
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => {
                              setSelectedDocumentTypeIds(prev => {
                                if (prev.includes(doc.id)) {
                                  if (prev.length === 1) return prev; // Keep at least one selected
                                  return prev.filter(id => id !== doc.id);
                                } else {
                                  return [...prev, doc.id];
                                }
                              });
                            }}
                            className={`flex items-center justify-between p-3.5 border-2 rounded-2xl transition-all cursor-pointer text-left ${
                              isSelected
                                ? 'border-rose-500 bg-rose-50/50 text-rose-950 font-bold shadow-sm'
                                : 'border-slate-100 bg-slate-50 hover:bg-slate-100/70 text-slate-700 font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={isSelected ? 'text-rose-600' : 'text-slate-400'}>
                                {getDocIcon(doc.icon)}
                              </div>
                              <span className="text-xs sm:text-sm font-semibold">{doc.name}</span>
                            </div>
                            <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
                              isSelected
                                ? 'bg-rose-500 border-rose-500 text-white'
                                : 'border-slate-300 bg-white'
                            }`}>
                              {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <select
                      value={documentTypeId}
                      onChange={(e) => setDocumentTypeId(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none font-medium"
                      id="form-doc-type"
                    >
                      {DOCUMENT_CONFIGS.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {formType === 'PERDANT' ? (
                  <div className="sm:col-span-2 space-y-6">
                    {/* Section header for documents details */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
                      <h3 className="text-sm font-black uppercase text-slate-800 tracking-wider flex items-center gap-2">
                        <FileCheck className="w-5 h-5 text-rose-500" />
                        Détails des documents sélectionnés ({selectedDocumentTypeIds.length})
                      </h3>
                      {selectedDocumentTypeIds.length > 1 && (
                        <button
                          type="button"
                          onClick={applyFirstNameToAll}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-xl transition-all cursor-pointer self-start"
                        >
                          Copier le nom du 1er document sur tous
                        </button>
                      )}
                    </div>

                    {/* Render custom fields for each selected document */}
                    <div className="space-y-6">
                      {selectedDocumentTypeIds.map((docId, index) => {
                        const docConfig = DOCUMENT_CONFIGS.find(d => d.id === docId);
                        const docFieldConfig = DOC_FIELDS_CONFIG[docId];
                        const data = docsData[docId] || { ownerName: '', documentNumber: '', inputMode: 'photo' };

                        if (!docConfig || !docFieldConfig) return null;

                        const isPhotoMode = (data.inputMode || 'photo') === 'photo';

                        return (
                          <div key={docId} className="p-5 sm:p-6 bg-slate-50/50 border border-slate-100 rounded-3xl space-y-5 text-left relative hover:border-rose-100 transition-all">
                            {/* Document Header */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 bg-rose-100 text-rose-600 rounded-xl">
                                  {getDocIcon(docConfig.icon)}
                                </div>
                                <div>
                                  <span className="text-xs font-black uppercase tracking-wider text-rose-800 block">
                                    Document {index + 1} : {docConfig.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-bold">Renseignez les détails pour ce document</span>
                                </div>
                              </div>

                              {/* Saisie mode switcher */}
                              <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => updateDocField(docId, 'inputMode', 'photo')}
                                  className={`py-1.5 px-3 text-center text-[10px] sm:text-xs font-black rounded-lg transition-all cursor-pointer ${
                                    isPhotoMode
                                      ? 'bg-white text-rose-600 shadow-sm'
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  Par Photo (OCR)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateDocField(docId, 'inputMode', 'manual')}
                                  className={`py-1.5 px-3 text-center text-[10px] sm:text-xs font-black rounded-lg transition-all cursor-pointer ${
                                    !isPhotoMode
                                      ? 'bg-white text-rose-600 shadow-sm'
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  Remplir sans photo
                                </button>
                              </div>
                            </div>

                            {/* Photo upload view */}
                            {isPhotoMode && (
                              <div className="space-y-4">
                                <div className="bg-rose-50/40 border border-rose-100 rounded-2xl p-3 text-left text-xs text-rose-950 font-medium">
                                  <strong>Matching intelligent :</strong> Téléchargez une photo nette du Recto et du Verso de votre document égaré. Notre IA (OCR) pré-remplira le formulaire pour un matching optimal.
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                  {/* Recto */}
                                  <div className="space-y-1.5">
                                    <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                                      Photo Recto (Face avant) <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="border border-dashed border-slate-200 hover:border-rose-500/50 rounded-xl p-3 transition-all text-center relative bg-white h-28 flex flex-col justify-center items-center">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handleDocFileChange(docId, 'recto', e)}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                      />
                                      {data.filePreviewRecto ? (
                                        <div className="space-y-1">
                                          <img
                                            src={data.filePreviewRecto}
                                            alt="Recto Preview"
                                            className="h-14 mx-auto rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                                          />
                                          <p className="text-[9px] font-bold text-emerald-600">Recto chargé ! Modifier</p>
                                        </div>
                                      ) : (
                                        <div className="space-y-1 text-slate-400">
                                          <Upload className="w-5 h-5 mx-auto text-slate-400" />
                                          <p className="text-[10px] font-bold text-slate-600">Devant de la pièce</p>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Verso */}
                                  <div className="space-y-1.5">
                                    <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                                      Photo Verso (Face arrière) <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="border border-dashed border-slate-200 hover:border-rose-500/50 rounded-xl p-3 transition-all text-center relative bg-white h-28 flex flex-col justify-center items-center">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => handleDocFileChange(docId, 'verso', e)}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                      />
                                      {data.filePreviewVerso ? (
                                        <div className="space-y-1">
                                          <img
                                            src={data.filePreviewVerso}
                                            alt="Verso Preview"
                                            className="h-14 mx-auto rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                                          />
                                          <p className="text-[9px] font-bold text-emerald-600">Verso chargé ! Modifier</p>
                                        </div>
                                      ) : (
                                        <div className="space-y-1 text-slate-400">
                                          <Upload className="w-5 h-5 mx-auto text-slate-400" />
                                          <p className="text-[10px] font-bold text-slate-600">Derrière de la pièce</p>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {(!data.filePreviewRecto || !data.filePreviewVerso) ? (
                                  <p className="text-[10px] text-rose-600 font-bold bg-rose-50 border border-rose-100 rounded-lg p-2">
                                    Chargez le Recto et le Verso pour lancer l'extraction automatique par l'IA.
                                  </p>
                                ) : (
                                  <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-2xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
                                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                                    <div>
                                      <span><strong>Lecture OCR effectuée !</strong> Les informations ont été détectées. Veuillez les vérifier ci-dessous.</span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Form fields - always visible as pre-filled in photo mode, or clean in manual mode */}
                            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 transition-all duration-300 ${isPhotoMode && (!data.filePreviewRecto || !data.filePreviewVerso) ? 'opacity-45 pointer-events-none' : 'opacity-100'}`}>
                              {isPhotoMode && (
                                <div className="sm:col-span-2">
                                  <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider bg-indigo-50 border border-indigo-100/60 px-2.5 py-1 rounded-lg">
                                    Vérification des données extraites
                                  </span>
                                </div>
                              )}

                              {/* Owner Name field */}
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                  Nom complet inscrit sur le document <span className="text-rose-500">*</span>
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={data.ownerName}
                                  onChange={(e) => updateDocField(docId, 'ownerName', e.target.value)}
                                  placeholder="Nom complet EXACT"
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all text-xs text-slate-800 outline-none font-semibold"
                                />
                              </div>

                              {/* Document Number field */}
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                  Numéro du document {docId === 'bank-card' ? '(4 derniers chiffres)' : '(si connu)'}
                                </label>
                                <input
                                  type="text"
                                  value={data.documentNumber}
                                  onChange={(e) => updateDocField(docId, 'documentNumber', e.target.value)}
                                  placeholder={docId === 'bank-card' ? "ex: 4321" : "ex: C01234..."}
                                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all text-xs text-slate-800 outline-none font-mono font-semibold"
                                />
                                {docId === 'bank-card' && (
                                  <p className="text-[9px] text-amber-600 font-bold mt-1">N'entrez jamais le code complet !</p>
                                )}
                              </div>

                              {/* Birth Date (CNI only) */}
                              {docId === 'cni' && (
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                    Date de naissance <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="date"
                                    required
                                    value={data.birthDate || ''}
                                    onChange={(e) => updateDocField(docId, 'birthDate', e.target.value)}
                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all text-xs text-slate-800 outline-none font-semibold"
                                  />
                                </div>
                              )}

                              {/* Birth Place (CNI only) */}
                              {docId === 'cni' && (
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                    Lieu de naissance <span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={data.birthPlace || ''}
                                    onChange={(e) => updateDocField(docId, 'birthPlace', e.target.value)}
                                    placeholder="ex: Abidjan"
                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all text-xs text-slate-800 outline-none font-semibold"
                                  />
                                </div>
                              )}

                              {/* Extra Field for passport/license/bank-card */}
                              {docId !== 'cni' && (
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                                    {docId === 'passport' ? 'Pays émetteur / Nationalité' : docId === 'license' ? 'Catégorie du permis (ex: A, B, C)' : 'Banque émettrice (ex: SGCI, ECOBANK)'}
                                  </label>
                                  <input
                                    type="text"
                                    value={data.extraField1 || ''}
                                    onChange={(e) => updateDocField(docId, 'extraField1', e.target.value)}
                                    placeholder={docId === 'passport' ? "ex: Côte d'Ivoire" : docId === 'license' ? "ex: B" : "ex: SIB"}
                                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all text-xs text-slate-800 outline-none font-semibold"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Shared Information Header */}
                    <div className="border-t border-slate-100 pt-6 mt-4">
                      <h3 className="text-sm font-black uppercase text-slate-800 tracking-wider flex items-center gap-2 mb-4">
                        <MapPin className="w-5 h-5 text-indigo-500" />
                        Circonstances de la perte (Communes aux documents)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                        {/* Date of loss */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                            Date de perte probable <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="date"
                            required
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none"
                          />
                        </div>

                        {/* Place of loss */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                            Lieu de perte probable <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={place}
                            onChange={(e) => setPlace(e.target.value)}
                            placeholder="ex: Cocody Saint-Jean, Abidjan"
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none"
                          />
                        </div>

                        {/* Description Context */}
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                            Description & Contexte de la perte (Facultatif)
                          </label>
                          <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            rows={3}
                            placeholder="Détails facilitant l'identification par l'inventeur (ex: perdu dans un taxi à Cocody)..."
                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none resize-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Capture Recto / Verso section */}
                    <div className="sm:col-span-2 space-y-4">
                      <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-4 text-left mb-2">
                        <p className="text-xs text-indigo-950 font-semibold leading-relaxed">
                          <strong>Pas besoin de saisir manuellement les informations !</strong> Faites simplement une capture nette du <strong>Recto</strong> (face avant) et du <strong>Verso</strong> (face arrière) de la pièce trouvée. Notre système de lecture automatique (OCR) extrait instantanément l'identité du titulaire.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Recto (Face avant) */}
                        <div className="space-y-2 text-left">
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Photo Recto (Face avant) <span className="text-rose-500">*</span>
                          </label>
                          <div className="border-2 border-dashed border-slate-200 hover:border-indigo-500/50 rounded-2xl p-5 transition-all text-center relative bg-slate-50 hover:bg-indigo-50/20 h-44 flex flex-col justify-center items-center">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleFileChangeRecto}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              id="document-recto-uploader"
                            />
                            {filePreviewRecto ? (
                              <div className="space-y-1">
                                <img
                                  src={filePreviewRecto}
                                  alt="Recto Preview"
                                  className="h-24 mx-auto rounded-lg object-contain border border-slate-200 bg-white p-1"
                                />
                                <p className="text-[10px] font-bold text-emerald-600">Recto chargé ! Modifier</p>
                              </div>
                            ) : (
                              <div className="space-y-2 text-slate-400">
                                <Upload className="w-7 h-7 mx-auto text-slate-400" />
                                <p className="text-[11px] font-bold text-slate-600">Charger ou photographier le Recto</p>
                                <p className="text-[9px]">Face avant de la pièce</p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Verso (Face arrière) */}
                        <div className="space-y-2 text-left">
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Photo Verso (Face arrière) <span className="text-rose-500">*</span>
                          </label>
                          <div className="border-2 border-dashed border-slate-200 hover:border-indigo-500/50 rounded-2xl p-5 transition-all text-center relative bg-slate-50 hover:bg-indigo-50/20 h-44 flex flex-col justify-center items-center">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleFileChangeVerso}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              id="document-verso-uploader"
                            />
                            {filePreviewVerso ? (
                              <div className="space-y-1">
                                <img
                                  src={filePreviewVerso}
                                  alt="Verso Preview"
                                  className="h-24 mx-auto rounded-lg object-contain border border-slate-200 bg-white p-1"
                                />
                                <p className="text-[10px] font-bold text-emerald-600">Verso chargé ! Modifier</p>
                              </div>
                            ) : (
                              <div className="space-y-2 text-slate-400">
                                <Upload className="w-7 h-7 mx-auto text-slate-400" />
                                <p className="text-[11px] font-bold text-slate-600">Charger ou photographier le Verso</p>
                                <p className="text-[9px]">Face arrière de la pièce</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Date of discovery */}
                    <div className="text-left">
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        Date de découverte <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none"
                      />
                    </div>

                    {/* Place of discovery */}
                    <div className="text-left">
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        Lieu de découverte <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={place}
                        onChange={(e) => setPlace(e.target.value)}
                        placeholder="ex: Abidjan, Cocody Saint-Jean"
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none"
                      />
                    </div>

                    {/* Description Context (Mandatory) */}
                    <div className="sm:col-span-2 text-left">
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                        Description & Contexte de découverte <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        value={description}
                        required
                        onChange={(e) => setDescription(e.target.value)}
                        rows={3}
                        placeholder="Ex: CNI trouvée par terre près de l'arrêt de bus. Légèrement rayée au dos mais très lisible. Décrivez l'état de la pièce..."
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-slate-800 outline-none resize-none"
                      />
                    </div>
                  </>
                )}

              </div>

              {/* Submit Action Block */}
              <div className="pt-6 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  className={`w-full sm:w-auto px-8 py-4 text-white font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    formType === 'PERDANT'
                      ? 'bg-rose-500 hover:bg-rose-600 shadow-rose-100'
                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-100'
                  }`}
                  id="submit-declaration-btn"
                >
                  {formType === 'PERDANT' ? (
                    <>
                      <span>Lancer la recherche</span>
                    </>
                  ) : (
                    <>
                      <span>Activer l'Annonce (100 FCFA)</span>
                    </>
                  )}
                </button>
              </div>

            </form>
            )}
          </div>
        </div>

        {/* Interactive Payment Drawer simulation modal */}
        <AnimatePresence>
          {showPaymentModal && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/65 backdrop-blur-sm flex justify-center items-start sm:items-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full max-w-sm bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-100 my-auto"
              >
                {/* Checkout Header */}
                <div className="p-6 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-sm">Paiement Forfaitaire</h3>
                    <p className="text-xs text-slate-400">Activation de l'annonce découverte</p>
                  </div>
                  <strong className="text-lg font-black text-indigo-600 font-mono">100 FCFA</strong>
                </div>

                {/* Checkout Body */}
                <div className="p-6 space-y-6">
                  <p className="text-xs text-slate-500">
                    Pour valider l'enregistrement de votre annonce de découverte et nous aider à lutter contre le spam, réglez un droit symbolique de 100 FCFA.
                  </p>

                  {/* Payment Gateway Options */}
                  <div className="space-y-3">
                    <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
                      Sélectionnez un opérateur (Genius Pay)
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('wave')}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          paymentMethod === 'wave'
                            ? 'border-sky-500 bg-sky-50/50 ring-2 ring-sky-100'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <img 
                          src="https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/bf/f9/f8/bff9f874-954a-58f8-bca4-d62f84b609c1/AppIcon-0-0-1x_U007emarketing-0-5-0-85-220.png/230x0w.webp" 
                          alt="Wave Logo" 
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-lg object-cover shadow-sm shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] font-extrabold text-sky-900 leading-none">Wave</span>
                          <span className="text-[9px] text-sky-600/70 mt-0.5 leading-none">Sans frais</span>
                        </div>
                      </button>
                      
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('orange')}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          paymentMethod === 'orange'
                            ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-100'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <img 
                          src="https://is1-ssl.mzstatic.com/image/thumb/Purple122/v4/64/00/ec/6400ec52-c67d-9bc7-e325-18ffdf294bf8/AppIcon-0-0-1x_U007emarketing-0-0-0-7-0-0-sRGB-0-0-0-GLES2_U002c0-512MB-85-220-0-0.png/230x0w.webp" 
                          alt="Orange Money Logo" 
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-lg object-cover shadow-sm shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] font-extrabold text-orange-900 leading-none">Orange</span>
                          <span className="text-[9px] text-orange-600/70 mt-0.5 leading-none">Orange Money</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('mtn')}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          paymentMethod === 'mtn'
                            ? 'border-yellow-500 bg-yellow-50/50 ring-2 ring-yellow-100'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <img 
                          src="https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/4a/da/81/4ada818d-69b7-ea26-8090-e5bf3a71b315/AppIcon_User-0-1x_U007emarketing-0-10-0-85-220.png/230x0w.webp" 
                          alt="MTN MoMo Logo" 
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-lg object-cover shadow-sm shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] font-extrabold text-amber-900 leading-none">MTN MoMo</span>
                          <span className="text-[9px] text-amber-600/70 mt-0.5 leading-none">MTN Money</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('card')}
                        className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          paymentMethod === 'card'
                            ? 'border-slate-400 bg-slate-50 ring-2 ring-slate-100'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center border border-slate-200 text-slate-600 shrink-0 shadow-sm">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] font-extrabold text-slate-800 leading-none">Carte</span>
                          <span className="text-[9px] text-slate-500 mt-0.5 leading-none">Visa / MasterCard</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmFeePayment}
                    disabled={isPaying}
                    className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold rounded-xl transition-all text-xs uppercase tracking-wider shadow-md shadow-indigo-100"
                    id="confirm-fee-payment-btn"
                  >
                    {isPaying ? 'Paiement en cours...' : 'Régler 100 FCFA'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(false)}
                    className="w-full text-center text-xs text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    Annuler la déclaration
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </section>
  );
}
