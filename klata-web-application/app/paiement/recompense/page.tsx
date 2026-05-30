"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { IdCard, Shield, Info, Lock } from "lucide-react"

const paymentMethods = [
  { id: "orange", label: "Orange Money", color: "#FF6600" },
  { id: "mtn", label: "MTN MoMo", color: "#FFCC00", textColor: "text-black" },
  { id: "visa", label: "Visa", color: "#1A1F71" },
  { id: "mastercard", label: "Mastercard", color: "#EB001B" },
]

export default function PaiementRecompensePage() {
  const router = useRouter()
  const [selectedMethod, setSelectedMethod] = useState<string>("")
  const [phoneNumber, setPhoneNumber] = useState("")

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    router.push("/rendez-vous")
  }

  const isMobileMoney = selectedMethod === "orange" || selectedMethod === "mtn"

  const totalAmount = 3500
  const commission = 500
  const inventorAmount = 3000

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
                <p className="font-medium">Carte Nationale d&apos;Identité</p>
                <p className="text-sm text-muted-foreground">Récompense pour document trouvé</p>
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
                disabled={!selectedMethod || (isMobileMoney && !phoneNumber)}
              >
                <Lock className="w-4 h-4 mr-2" />
                Payer en séquestre - {totalAmount.toLocaleString()} FCFA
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
