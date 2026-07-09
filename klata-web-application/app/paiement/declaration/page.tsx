"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { IdCard, Shield, Check } from "lucide-react"
import { apiRequest } from "@/lib/api"
import { toast } from "sonner"
import { Suspense } from "react"

const paymentMethods = [
  { id: "orange", label: "Orange Money", color: "#FF6600" },
  { id: "mtn", label: "MTN MoMo", color: "#FFCC00", textColor: "text-black" },
  { id: "visa", label: "Visa", color: "#1A1F71" },
  { id: "mastercard", label: "Mastercard", color: "#EB001B" },
]

function PaiementDeclarationContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const declarationId = searchParams.get("id")
  const [selectedMethod, setSelectedMethod] = useState<string>("")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedMethod) return
    setIsLoading(true)

    try {
      // 1. Crée l'enregistrement de paiement
      const paymentResponse = await apiRequest("/transaction/paiements/", {
        method: "POST",
        body: JSON.stringify({
          declarations: declarationId ? [parseInt(declarationId)] : [],
        }),
      })

      // 2. Initie le paiement Genius Pay
      const initResponse = await apiRequest(`/transaction/paiements/${paymentResponse.id}/initier_paiement/`, {
        method: "POST",
      })

      toast.info("Redirection simulée vers Genius Pay...")

      // 3. Simule l'appel du webhook en tâche de fond pour valider automatiquement (mode démo)
      await apiRequest("/transaction/webhook/genius_pay/", {
        method: "POST",
        headers: {
          "X-Genius-Webhook-Token": "test-token-genius-pay-12345",
        },
        body: JSON.stringify({
          reference: initResponse.reference,
          statut: "SUCCESS",
        }),
      })

      toast.success("Félicitations, déclaration payée et publiée ! ✅")
      router.push("/dashboard")
    } catch (error: any) {
      toast.error(error.message || "Erreur lors du traitement du paiement.")
    } finally {
      setIsLoading(false)
    }
  }

  const isMobileMoney = selectedMethod === "orange" || selectedMethod === "mtn"

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
              Finaliser votre déclaration
            </h1>
            <p className="text-muted-foreground">
              Frais de déclaration pour rendre visible votre annonce
            </p>
          </div>

          {/* Progress Bar */}
          <div className="mb-8">
            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#10B981] text-white flex items-center justify-center">
                  <Check className="w-4 h-4" />
                </div>
                <span className="text-sm text-muted-foreground">Déclaration</span>
              </div>
              <div className="w-12 h-0.5 bg-accent" />
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-accent text-accent-foreground flex items-center justify-center text-sm font-bold">
                  2
                </div>
                <span className="text-sm font-medium">Paiement</span>
              </div>
            </div>
          </div>

          {/* Summary Card */}
          <Card className="p-4 mb-6 bg-muted/50">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <IdCard className="w-6 h-6 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-medium">Carte Nationale d&apos;Identité</p>
                <p className="text-sm text-muted-foreground">Déclaration de document trouvé</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold text-accent">100 FCFA</p>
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
                      htmlFor={method.id}
                      className={`flex items-center justify-center gap-2 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                        selectedMethod === method.id
                          ? "border-accent bg-accent/5"
                          : "border-border hover:border-accent/50"
                      }`}
                    >
                      <RadioGroupItem value={method.id} id={method.id} className="sr-only" />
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
                  <Label htmlFor="paymentPhone">Numéro {selectedMethod === "orange" ? "Orange Money" : "MTN MoMo"}</Label>
                  <div className="flex gap-2">
                    <div className="flex items-center gap-2 px-3 bg-muted border border-input rounded-lg">
                      <span className="text-sm font-medium">+225</span>
                    </div>
                    <Input
                      id="paymentPhone"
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
                disabled={!selectedMethod || (isMobileMoney && !phoneNumber) || isLoading}
              >
                {isLoading ? "Traitement..." : "Payer 100 FCFA"}
              </Button>

              {/* Security Note */}
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Shield className="w-4 h-4" />
                <span>Paiement sécurisé via Genius Pay</span>
              </div>
            </form>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default function PaiementDeclarationPage() {
  return (
    <Suspense fallback={<div className="text-center py-12">Chargement du paiement...</div>}>
      <PaiementDeclarationContent />
    </Suspense>
  )
}
