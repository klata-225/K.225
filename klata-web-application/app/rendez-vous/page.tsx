"use client"

import { useState, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { 
  CheckCircle, 
  MapPin, 
  Calendar, 
  Clock, 
  QrCode,
  FileText,
  AlertCircle,
  CalendarPlus
} from "lucide-react"
import { apiRequest } from "@/lib/api"
import { Suspense } from "react"

const instructions = [
  "Présentez-vous au commissariat à la date et l'heure indiquées",
  "Apportez une pièce d'identité valide pour la vérification",
  "Montrez le QR code de confirmation à l'agent",
  "L'inventeur sera présent pour vous remettre le document",
  "Le paiement sera libéré automatiquement après confirmation",
]

function RendezVousContent() {
  const searchParams = useSearchParams()
  const declarationId = searchParams.get("id")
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
        }
      } catch (error) {
        console.error("Erreur lors de la récupération de la transaction :", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchTransaction()
  }, [declarationId])

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Header />
        <main className="flex-1 py-12 text-center text-muted-foreground">
          Chargement des détails du rendez-vous...
        </main>
        <Footer />
      </div>
    )
  }

  const confirmationCode = transaction?.reference_genius 
    ? transaction.reference_genius.substring(0, 14).toUpperCase()
    : "KLT-2026-78542"

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-2xl">
          {/* Success Banner */}
          <div className="bg-[#10B981]/10 border border-[#10B981] rounded-lg p-4 mb-8 flex items-center gap-3">
            <CheckCircle className="w-6 h-6 text-[#10B981] flex-shrink-0" />
            <div>
              <p className="font-semibold text-[#10B981]">Rendez-vous confirmé !</p>
              <p className="text-sm text-muted-foreground">
                Votre rendez-vous au commissariat a été planifié avec succès.
              </p>
            </div>
          </div>

          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
              Rendez-vous au commissariat
            </h1>
            <p className="text-muted-foreground">
              Présentez-vous pour récupérer votre document
            </p>
          </div>

          {/* Appointment Details Card */}
          <Card className="p-6 mb-6">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h2 className="font-semibold text-lg">Détails du rendez-vous</h2>
                
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-primary mt-0.5" />
                    <div>
                      <p className="font-medium">Commissariat du 8ème arrondissement</p>
                      <p className="text-sm text-muted-foreground">
                        Boulevard Latrille, Cocody<br />
                        Abidjan, Côte d&apos;Ivoire
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-primary" />
                    <div>
                      <p className="font-medium">Mercredi 20 Janvier 2024</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-primary" />
                    <div>
                      <p className="font-medium">10:00 - 11:00</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* QR Code */}
              <div className="flex flex-col items-center justify-center p-4 bg-muted rounded-lg">
                <div className="w-32 h-32 bg-card rounded-lg flex items-center justify-center mb-3 border">
                  <QrCode className="w-20 h-20 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground text-center">
                  Code de confirmation
                </p>
                <p className="font-mono font-bold text-primary">{confirmationCode}</p>
              </div>
            </div>
          </Card>

          {/* Instructions Card */}
          <Card className="p-6 mb-6">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-lg">Instructions</h2>
            </div>
            
            <ul className="space-y-3">
              {instructions.map((instruction, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-sm font-bold flex items-center justify-center flex-shrink-0">
                    {index + 1}
                  </span>
                  <span className="text-muted-foreground">{instruction}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Map Placeholder */}
          <Card className="p-4 mb-6 bg-muted/50">
            <div className="aspect-video bg-muted rounded-lg flex items-center justify-center">
              <div className="text-center text-muted-foreground">
                <MapPin className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Carte du commissariat</p>
                <p className="text-xs">Boulevard Latrille, Cocody</p>
              </div>
            </div>
          </Card>

          {/* Warning */}
          <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#F59E0B] flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-[#F59E0B]">Important</p>
              <p className="text-muted-foreground">
                En cas d&apos;absence non justifiée, votre rendez-vous sera annulé et vous devrez 
                reprendre le processus de vérification. Le paiement vous sera remboursé sous 48h.
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-4">
            <Button size="lg" className="flex-1 bg-accent hover:bg-accent/90 text-accent-foreground">
              <CalendarPlus className="w-5 h-5 mr-2" />
              Ajouter à mon calendrier
            </Button>
            <Button asChild size="lg" variant="outline" className="flex-1">
              <Link href="/dashboard">Retour au tableau de bord</Link>
            </Button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default function RendezVousPage() {
  return (
    <Suspense fallback={<div className="text-center py-12">Chargement du rendez-vous...</div>}>
      <RendezVousContent />
    </Suspense>
  )
}
