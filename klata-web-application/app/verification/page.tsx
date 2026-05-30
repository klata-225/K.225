"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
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

export default function VerificationPage() {
  const router = useRouter()
  const [isConfirming, setIsConfirming] = useState(false)
  const [ownerConfirmed, setOwnerConfirmed] = useState(false)
  const [inventorConfirmed] = useState(false)

  const handleConfirm = () => {
    setIsConfirming(true)
    setOwnerConfirmed(true)
    // Simulate API call
    setTimeout(() => {
      setIsConfirming(false)
      // If both confirmed, redirect to payment
      router.push("/paiement/recompense")
    }, 2000)
  }

  const handleReject = () => {
    router.push("/dashboard")
  }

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
                    <p className="font-semibold">Carte Nationale d&apos;Identité</p>
                    <p className="text-sm text-muted-foreground">CNI</p>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Nom :</span>
                    <span className="font-medium">K******* A** M****</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Trouvé le :</span>
                    <span className="font-medium">15 Janvier 2024</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Lieu :</span>
                    <span className="font-medium">Cocody, Abidjan</span>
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
                <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <User className="w-8 h-8 text-muted-foreground" />
                </div>
                
                <p className="text-muted-foreground mb-4">
                  En attente de confirmation de l&apos;inventeur...
                </p>
                
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                  <div className="w-2 h-2 rounded-full bg-accent animate-pulse" style={{ animationDelay: "0.2s" }} />
                  <div className="w-2 h-2 rounded-full bg-accent animate-pulse" style={{ animationDelay: "0.4s" }} />
                </div>

                <p className="text-sm text-muted-foreground mt-6">
                  L&apos;inventeur sera notifié de votre confirmation.
                  <br />
                  Vous recevrez une notification dès qu&apos;il aura confirmé.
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
