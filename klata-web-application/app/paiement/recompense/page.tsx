"use client"

import { useState, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { IdCard, Shield, Info, Lock } from "lucide-react"
import { apiRequest } from "@/lib/api"
import { toast } from "sonner"
import { Suspense } from "react"
import Link from "next/link"

const paymentMethods = [
  { id: "orange", label: "Orange Money", color: "#FF6600" },
  { id: "mtn", label: "MTN MoMo", color: "#FFCC00", textColor: "text-black" },
  { id: "visa", label: "Visa", color: "#1A1F71" },
  { id: "mastercard", label: "Mastercard", color: "#EB001B" },
]

function PaiementRecompenseContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const transactionId = searchParams.get("id")
  const [selectedMethod, setSelectedMethod] = useState<string>("")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [transaction, setTransaction] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isProcessing, setIsProcessing] = useState(false)

  useEffect(() => {
    const fetchTx = async () => {
      if (!transactionId) return
      try {
        const res = await apiRequest(`/transaction/transactions/${transactionId}/`)
        setTransaction(res)
      } catch (error) {
        console.error("Erreur de chargement de la transaction :", error)
      } finally {
        setIsLoading(false)
      }
    }
    fetchTx()
  }, [transactionId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedMethod || !transaction) return
    setIsProcessing(true)

    try {
      // 1. Initier le séquestre
      const initResponse = await apiRequest(`/transaction/transactions/${transaction.id}/initier_sequestre/`, {
        method: "POST"
      })

      toast.info("Redirection simulée vers Genius Pay...")

      // 2. Simuler le webhook Genius Pay pour valider le séquestre (mode démo)
      await apiRequest("/transaction/webhook/genius_pay/", {
        method: "POST",
        headers: {
          "X-Genius-Webhook-Token": "test-token-genius-pay-12345"
        },
        body: JSON.stringify({
          reference: initResponse.reference,
          statut: "SUCCESS"
        })
      })

      toast.success("Récompense mise en séquestre sécurisé ! 🔒")
      router.push(`/rendez-vous?id=${transaction.declaration_perte}`)
    } catch (error: any) {
      toast.error(error.message || "Erreur lors du traitement du paiement.")
    } finally {
      setIsProcessing(false)
    }
  }

  const isMobileMoney = selectedMethod === "orange" || selectedMethod === "mtn"

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 py-12 text-center text-muted-foreground">
          Chargement de la transaction de récompense...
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
          <p className="mb-4">Transaction introuvable.</p>
          <Button asChild variant="outline">
            <Link href="/dashboard">Retour au tableau de bord</Link>
          </Button>
        </main>
        <Footer />
      </div>
    )
  }

  const rewardAmount = parseFloat(transaction.montant_recompense || "3000")
  const commission = 500
  const totalAmount = rewardAmount + commission
  const inventorAmount = rewardAmount

  const docTypeName = transaction.declaration_perte_detail?.type_document_detail?.nom || "CNI"
  const getFullLabel = (docType: string) => {
    switch (docType?.toUpperCase()) {
      case "CNI": return "Carte Nationale d'Identité"
      case "PASSEPORT": return "Passeport biométrique"
      case "PERMIS": return "Permis de conduire"
      case "CARTE_BANCAIRE": return "Carte bancaire"
      default: return "Document officiel"
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
              Payer la récompense
            </h1>
            <p className="text-muted-foreground">
              Payez en toute sécurité via le système de séquestre
            </p>
          </div>

          {/* Escrow Info Box */}
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-primary mb-1">Système de séquestre sécurisé</p>
                <p className="text-muted-foreground">
                  Votre paiement est bloqué jusqu&apos;à ce que l&apos;échange soit effectué au commissariat. 
                  L&apos;inventeur ne recevra l&apos;argent qu&apos;après confirmation de la remise du document.
                </p>
              </div>
            </div>
          </div>

          {/* Amount Breakdown */}
          <Card className="p-4 mb-6">
            <div className="flex items-center gap-4 mb-4 pb-4 border-b">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <IdCard className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="font-medium">{getFullLabel(docTypeName)}</p>
                <p className="text-sm text-muted-foreground">Récompense pour document trouvé ({docTypeName.toUpperCase()})</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Montant total</span>
                <span className="font-medium">{totalAmount.toLocaleString()} FCFA</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Commission KLATA</span>
                <span className="font-medium">{commission.toLocaleString()} FCFA</span>
              </div>
              <div className="flex justify-between text-sm pt-2 border-t">
                <span className="text-muted-foreground">L&apos;inventeur recevra</span>
                <span className="font-bold text-[#10B981]">{inventorAmount.toLocaleString()} FCFA</span>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Payment Methods */}
              <div className="space-y-3">
                <Label className="text-base font-semibold">Mode de paiement</Label>
                <RadioGroup
                  value={selectedMethod}
                  onValueChange={setSelectedMethod}
                  className="grid grid-cols-2 gap-3"
                >
                  {paymentMethods.map((method) => (
                    <Label
                      key={method.id}
                      htmlFor={`escrow-${method.id}`}
                      className={`flex items-center justify-center gap-2 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                        selectedMethod === method.id
                          ? "border-accent bg-accent/5"
                          : "border-border hover:border-accent/50"
                      }`}
                    >
                      <RadioGroupItem value={method.id} id={`escrow-${method.id}`} className="sr-only" />
                      <div
                        className={`px-3 py-1 rounded text-white text-sm font-bold ${method.textColor || "text-white"}`}
                        style={{ backgroundColor: method.color }}
                      >
                        {method.label}
                      </div>
                    </Label>
                  ))}
                </RadioGroup>
              </div>

              {/* Phone Number for Mobile Money */}
              {isMobileMoney && (
                <div className="space-y-2">
                  <Label htmlFor="escrowPaymentPhone">Numéro {selectedMethod === "orange" ? "Orange Money" : "MTN MoMo"}</Label>
                  <div className="flex gap-2">
                    <div className="flex items-center gap-2 px-3 bg-muted border border-input rounded-lg">
                      <span className="text-sm font-medium">+225</span>
                    </div>
                    <Input
                      id="escrowPaymentPhone"
                      type="tel"
                      placeholder="07 00 00 00 00"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="flex-1"
                      required={isMobileMoney}
                    />
                  </div>
                </div>
              )}

              <Button 
                type="submit" 
                size="lg" 
                className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                disabled={!selectedMethod || (isMobileMoney && !phoneNumber) || isProcessing}
              >
                <Lock className="w-4 h-4 mr-2" />
                {isProcessing ? "Traitement..." : `Payer en séquestre - ${totalAmount.toLocaleString()} FCFA`}
              </Button>

              {/* Security Note */}
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Shield className="w-4 h-4" />
                <span>Argent bloqué jusqu&apos;à l&apos;échange au commissariat</span>
              </div>
            </form>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default function PaiementRecompensePage() {
  return (
    <Suspense fallback={<div className="text-center py-12">Chargement du paiement...</div>}>
      <PaiementRecompenseContent />
    </Suspense>
  )
}
