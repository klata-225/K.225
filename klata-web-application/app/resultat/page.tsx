"use client"

import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { CheckCircle, AlertCircle, IdCard, MapPin, Calendar, Eye, EyeOff } from "lucide-react"
import { Suspense } from "react"

function ResultContent() {
  const searchParams = useSearchParams()
  const found = searchParams.get("found") === "true"

  if (found) {
    return (
      <div className="space-y-6">
        {/* Success Banner */}
        <div className="bg-[#10B981]/10 border border-[#10B981] rounded-lg p-4 flex items-center gap-3">
          <CheckCircle className="w-6 h-6 text-[#10B981] flex-shrink-0" />
          <p className="text-[#10B981] font-medium">
            Un document correspondant a été trouvé !
          </p>
        </div>

        {/* Blurred Document Preview */}
        <Card className="p-6 relative overflow-hidden">
          <div className="absolute inset-0 bg-card/50 backdrop-blur-sm z-10 flex items-center justify-center">
            <div className="text-center p-6">
              <EyeOff className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
              <p className="text-muted-foreground font-medium">
                Détails masqués pour des raisons de sécurité
              </p>
            </div>
          </div>
          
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
            
            <div className="grid gap-3">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Eye className="w-4 h-4" />
                <span>K******* A** M****</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="w-4 h-4" />
                <span>Trouvé le **/**/2024</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="w-4 h-4" />
                <span>C******, Abidjan</span>
              </div>
            </div>
          </div>
        </Card>

        {/* CTA */}
        <div className="text-center space-y-4">
          <p className="text-muted-foreground">
            Créez un compte pour vérifier si c&apos;est bien votre document
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Link href="/auth">Créer mon compte</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-primary text-primary">
              <Link href="/auth">Se connecter</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Info Banner */}
      <div className="bg-muted border border-border rounded-lg p-4 flex items-center gap-3">
        <AlertCircle className="w-6 h-6 text-muted-foreground flex-shrink-0" />
        <p className="text-muted-foreground font-medium">
          Aucune correspondance trouvée pour le moment
        </p>
      </div>

      {/* Message */}
      <Card className="p-6 text-center">
        <div className="max-w-md mx-auto space-y-4">
          <div className="w-16 h-16 rounded-full bg-muted mx-auto flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-semibold">Pas encore de correspondance</h2>
          <p className="text-muted-foreground">
            Votre document n&apos;a pas encore été déclaré comme trouvé sur notre plateforme. 
            Laissez vos coordonnées pour être alerté dès qu&apos;une correspondance est trouvée.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
            <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground">
              <Link href="/auth">Créer une alerte</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/">Revenir plus tard</Link>
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

export default function ResultatPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
              Résultat de la recherche
            </h1>
          </div>

          <Suspense fallback={<div className="text-center py-8">Chargement...</div>}>
            <ResultContent />
          </Suspense>
        </div>
      </main>

      <Footer />
    </div>
  )
}
