"use client"

import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { 
  IdCard, 
  MapPin, 
  Calendar, 
  Check, 
  X, 
  User,
  Loader2
} from "lucide-react"
import { apiRequest } from "@/lib/api"
import { toast } from "sonner"
import { Suspense } from "react"

function VerificationContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const declarationId = searchParams.get("id")
  const [isConfirming, setIsConfirming] = useState(false)
  const [ownerConfirmed, setOwnerConfirmed] = useState(false)
  const [inventorConfirmed, setInventorConfirmed] = useState(false)
  const [transaction, setTransaction] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const fetchTransaction = async () => {
      if (!declarationId) return
      try {
        const res = await apiRequest("/transaction/transactions/")
        const txList = Array.isArray(res) ? res : (res.results || [])
        const decId = parseInt(declarationId)
        
        const matchTx = txList.find((tx: any) => 
          tx.declaration_perte === decId || tx.declaration_decouverte === decId
        )

        if (matchTx) {
          setTransaction(matchTx)
          // Si le statut est en_sequestre ou plus avancé, c'est déjà payé/confirmé par le proprio
          setOwnerConfirmed(matchTx.statut !== "en_attente")
          // L'inventeur a déjà fait son boulot (la déclaration de découverte), donc on peut marquer à true ou selon le statut
          setInventorConfirmed(true)
        }
      } catch (error) {
        console.error("Erreur de récupération de la transaction :", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchTransaction()
  }, [declarationId])

  const handleConfirm = () => {
    setIsConfirming(true)
    setTimeout(() => {
      setIsConfirming(false)
      if (transaction) {
        router.push(`/paiement/recompense?id=${transaction.id}`)
      } else {
        toast.error("Impossible de procéder au paiement : transaction introuvable.")
      }
    }, 1000)
  }

  const handleReject = () => {
    router.push("/dashboard")
  }

  const getFullLabel = (docType: string) => {
    switch (docType?.toUpperCase()) {
      case "CNI": return "Carte Nationale d'Identité"
      case "PASSEPORT": return "Passeport biométrique"
      case "PERMIS": return "Permis de conduire"
      case "CARTE_BANCAIRE": return "Carte bancaire"
      default: return "Document officiel"
    }
  }

  const maskName = (str: string) => {
    if (!str) return ""
    return str.split(" ").map(word => {
      if (word.length <= 1) return "*"
      if (word.length <= 3) return word[0] + "*".repeat(word.length - 1)
      return word[0] + "*".repeat(word.length - 2) + word[word.length - 1]
    }).join(" ")
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/A"
    try {
      const d = new Date(dateStr)
      return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    } catch {
      return dateStr
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 py-12 text-center text-muted-foreground">
          Chargement de la vérification...
        </main>
        <Footer />
      </div>
    )
  }

  if (!transaction) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 py-12 text-center text-muted-foreground">
          <p className="mb-4">Aucune correspondance ou transaction en cours trouvée pour cette déclaration.</p>
          <Button asChild variant="outline">
            <Link href="/dashboard">Retour au tableau de bord</Link>
          </Button>
        </main>
        <Footer />
      </div>
    )
  }

  const lossDec = transaction.declaration_perte_detail
  const findDec = transaction.declaration_decouverte_detail
  const docType = lossDec?.type_document_detail?.nom || findDec?.type_document_detail?.nom || "CNI"
  const name = lossDec?.nom_proprietaire || findDec?.nom_sur_document || ""
  const dateFound = findDec?.date_decouverte || ""
  const locationFound = findDec?.lieu_decouverte || ""

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-4xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
              Vérification du document
            </h1>
            <p className="text-muted-foreground">
              Confirmez si ce document vous appartient
            </p>
          </div>

          {/* Progress Indicator */}
          <div className="flex items-center justify-center gap-4 mb-8">
            <div className="flex flex-col items-center gap-2">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                ownerConfirmed ? "bg-[#10B981] text-white" : "bg-muted text-muted-foreground"
              }`}>
                {ownerConfirmed ? <Check className="w-5 h-5" /> : <User className="w-5 h-5" />}
              </div>
              <span className="text-xs text-muted-foreground">Propriétaire</span>
            </div>
            <div className={`w-16 h-0.5 ${ownerConfirmed && inventorConfirmed ? "bg-[#10B981]" : "bg-border"}`} />
            <div className="flex flex-col items-center gap-2">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                inventorConfirmed ? "bg-[#10B981] text-white" : "bg-muted text-muted-foreground"
              }`}>
                {inventorConfirmed ? <Check className="w-5 h-5" /> : <User className="w-5 h-5" />}
              </div>
              <span className="text-xs text-muted-foreground">Inventeur</span>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Document Info */}
            <Card className="p-6">
              <h2 className="text-lg font-semibold mb-4">Informations du document</h2>
              
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                    <IdCard className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <p className="font-semibold">{getFullLabel(docType)}</p>
                    <p className="text-sm text-muted-foreground">{docType.toUpperCase()}</p>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Nom :</span>
                    <span className="font-medium">{maskName(name)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Trouvé le :</span>
                    <span className="font-medium">{formatDate(dateFound)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Lieu :</span>
                    <span className="font-medium">{locationFound}</span>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button 
                    onClick={handleConfirm}
                    disabled={isConfirming || ownerConfirmed}
                    className="flex-1 bg-[#10B981] hover:bg-[#10B981]/90 text-white"
                  >
                    {isConfirming ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Check className="w-4 h-4 mr-2" />
                    )}
                    C&apos;est mon document
                  </Button>
                  <Button 
                    onClick={handleReject}
                    variant="outline"
                    className="flex-1 border-destructive text-destructive hover:bg-destructive hover:text-white"
                    disabled={isConfirming}
                  >
                    <X className="w-4 h-4 mr-2" />
                    Ce n&apos;est pas le mien
                  </Button>
                </div>
              </div>
            </Card>

            {/* Waiting Status */}
            <Card className="p-6">
              <h2 className="text-lg font-semibold mb-4">Statut de l&apos;inventeur</h2>
              
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="w-16 h-16 rounded-full bg-[#10B981]/15 flex items-center justify-center mb-4">
                  <User className="w-8 h-8 text-[#10B981]" />
                </div>
                
                <p className="text-muted-foreground mb-4">
                  L&apos;inventeur a déclaré avoir trouvé ce document.
                </p>

                <p className="text-sm text-muted-foreground">
                  Après confirmation de votre part, vous pourrez procéder au paiement de la récompense en séquestre.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default function VerificationPage() {
  return (
    <Suspense fallback={<div className="text-center py-12">Chargement du module de vérification...</div>}>
      <VerificationContent />
    </Suspense>
  )
}
