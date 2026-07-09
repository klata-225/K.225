"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { DocumentTypeSelector, type DocumentType } from "@/components/document-type-card"
import { Search, Info } from "lucide-react"
import { apiRequest } from "@/lib/api"
import { toast } from "sonner"

export default function RechercherPage() {
  const router = useRouter()
  const [selectedType, setSelectedType] = useState<DocumentType | undefined>()
  const [formData, setFormData] = useState({
    numeroDocument: "",
    nomComplet: "",
    dateNaissance: "",
    lieuNaissance: "",
    taille: "",
    datePerte: "",
    lieuPerte: "",
    description: "",
  })
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedType) return
    setIsLoading(true)

    try {
      const response = await apiRequest("/document/pertes/rechercher/", {
        method: "POST",
        body: JSON.stringify({
          type_document: selectedType,
          nom_proprietaire: formData.nomComplet,
          numero_document: formData.numeroDocument,
        }),
      })

      // Redirige vers la page résultat avec les paramètres correspondants
      const params = new URLSearchParams({
        found: String(response.correspondance),
        type: selectedType,
        name: formData.nomComplet,
        num: formData.numeroDocument,
        dob: formData.dateNaissance,
        pob: formData.lieuNaissance,
        height: formData.taille,
        d_lost: formData.datePerte,
        l_lost: formData.lieuPerte,
        desc: formData.description,
      })

      router.push(`/resultat?${params.toString()}`)
    } catch (error: any) {
      toast.error(error.message || "Impossible d'effectuer la recherche.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-2xl">
          <div className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
              Rechercher un document perdu
            </h1>
            <p className="text-muted-foreground">
              Remplissez les informations ci-dessous pour lancer la recherche
            </p>
          </div>

          <Card className="p-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Document Type */}
              <div className="space-y-3">
                <Label className="text-base font-semibold">Type de document</Label>
                <DocumentTypeSelector
                  value={selectedType}
                  onChange={setSelectedType}
                  size="md"
                />
              </div>

              {/* Form Fields */}
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="numeroDocument">Numéro du document (optionnel)</Label>
                  <Input
                    id="numeroDocument"
                    placeholder="Ex: CI-1234567890"
                    value={formData.numeroDocument}
                    onChange={(e) => setFormData({ ...formData, numeroDocument: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="nomComplet">Nom complet du propriétaire *</Label>
                  <Input
                    id="nomComplet"
                    placeholder="Ex: KOUASSI Aya Marie"
                    value={formData.nomComplet}
                    onChange={(e) => setFormData({ ...formData, nomComplet: e.target.value })}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="dateNaissance">Date de naissance *</Label>
                    <Input
                      id="dateNaissance"
                      type="date"
                      value={formData.dateNaissance}
                      onChange={(e) => setFormData({ ...formData, dateNaissance: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lieuNaissance">Lieu de naissance *</Label>
                    <Input
                      id="lieuNaissance"
                      placeholder="Ex: Abidjan"
                      value={formData.lieuNaissance}
                      onChange={(e) => setFormData({ ...formData, lieuNaissance: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="taille">Taille approximative (optionnel)</Label>
                  <Input
                    id="taille"
                    placeholder="Ex: 1m70"
                    value={formData.taille}
                    onChange={(e) => setFormData({ ...formData, taille: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="datePerte">Date de perte *</Label>
                    <Input
                      id="datePerte"
                      type="date"
                      value={formData.datePerte}
                      onChange={(e) => setFormData({ ...formData, datePerte: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lieuPerte">Lieu de perte *</Label>
                    <Input
                      id="lieuPerte"
                      placeholder="Ex: Cocody, Abidjan"
                      value={formData.lieuPerte}
                      onChange={(e) => setFormData({ ...formData, lieuPerte: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description (optionnel)</Label>
                  <Textarea
                    id="description"
                    placeholder="Toute information supplémentaire qui pourrait aider..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                  />
                </div>
              </div>

              <Button 
                type="submit" 
                size="lg" 
                className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                disabled={!selectedType || isLoading}
              >
                <Search className="w-5 h-5 mr-2" />
                {isLoading ? "Recherche en cours..." : "Lancer la recherche"}
              </Button>

              <div className="flex items-start gap-2 p-3 bg-muted rounded-lg">
                <Info className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground">
                  Cette recherche est anonyme et gratuite. Vos données ne seront partagées qu&apos;en cas de correspondance trouvée.
                </p>
              </div>
            </form>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  )
}
