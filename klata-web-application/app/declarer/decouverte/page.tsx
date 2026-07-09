"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { DocumentTypeSelector, type DocumentType } from "@/components/document-type-card"
import { Upload, ArrowRight, Check } from "lucide-react"
import { apiRequest } from "@/lib/api"
import { toast } from "sonner"

export default function DeclarerDecouvertePage() {
  const router = useRouter()
  const [selectedType, setSelectedType] = useState<DocumentType | undefined>()
  const [formData, setFormData] = useState({
    numeroDocument: "",
    nomVisible: "",
    dateDecouverte: "",
    lieuDecouverte: "",
  })
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setUploadedFile(e.target.files[0])
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedType) return
    setIsLoading(true)

    try {
      // 1. Résolution dynamique du type de document
      const typesResponse = await apiRequest("/document/types/")
      const types = Array.isArray(typesResponse) ? typesResponse : (typesResponse.results || [])
      const codeNom = selectedType.replace("-", "_").toUpperCase()
      const typeObj = types.find((t: any) => t.nom === codeNom)

      if (!typeObj) {
        throw new Error("Type de document invalide ou non supporté.")
      }

      // 2. Préparation du FormData (Multipart)
      const data = new FormData()
      data.append("type_document", String(typeObj.id))
      data.append("numero_document", formData.numeroDocument)
      data.append("nom_sur_document", formData.nomVisible)
      data.append("date_decouverte", formData.dateDecouverte)
      data.append("lieu_decouverte", formData.lieuDecouverte)
      if (uploadedFile) {
        data.append("photo_document", uploadedFile)
      }

      // 3. Appel de l'API
      const response = await apiRequest("/document/decouvertes/", {
        method: "POST",
        body: data,
      })

      toast.success("Déclaration enregistrée avec succès !")
      
      // Redirection vers le paiement de la déclaration
      router.push(`/paiement/declaration?id=${response.id}`)
    } catch (error: any) {
      toast.error(error.message || "Erreur lors de l'enregistrement de la déclaration.")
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
              Déclarer un document trouvé
            </h1>
            <p className="text-muted-foreground">
              Aidez quelqu&apos;un à retrouver son document
            </p>
          </div>

          {/* Progress Bar */}
          <div className="mb-8">
            <div className="flex items-center justify-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-accent text-accent-foreground flex items-center justify-center text-sm font-bold">
                  1
                </div>
                <span className="text-sm font-medium">Déclaration</span>
              </div>
              <div className="w-12 h-0.5 bg-border" />
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-sm font-bold">
                  2
                </div>
                <span className="text-sm text-muted-foreground">Paiement</span>
              </div>
            </div>
          </div>

          <Card className="p-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Document Type */}
              <div className="space-y-3">
                <Label className="text-base font-semibold">Type de document trouvé *</Label>
                <DocumentTypeSelector
                  value={selectedType}
                  onChange={setSelectedType}
                  size="md"
                />
              </div>

              {/* Form Fields */}
              <div className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="numeroDocument">Numéro du document (si visible)</Label>
                  <Input
                    id="numeroDocument"
                    placeholder="Ex: CI-1234567890"
                    value={formData.numeroDocument}
                    onChange={(e) => setFormData({ ...formData, numeroDocument: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="nomVisible">Nom visible sur le document *</Label>
                  <Input
                    id="nomVisible"
                    placeholder="Ex: KOUASSI Aya Marie"
                    value={formData.nomVisible}
                    onChange={(e) => setFormData({ ...formData, nomVisible: e.target.value })}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="dateDecouverte">Date de découverte *</Label>
                    <Input
                      id="dateDecouverte"
                      type="date"
                      value={formData.dateDecouverte}
                      onChange={(e) => setFormData({ ...formData, dateDecouverte: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lieuDecouverte">Lieu de découverte *</Label>
                    <Input
                      id="lieuDecouverte"
                      placeholder="Ex: Cocody, Abidjan"
                      value={formData.lieuDecouverte}
                      onChange={(e) => setFormData({ ...formData, lieuDecouverte: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {/* Photo Upload */}
                <div className="space-y-2">
                  <Label>Photo du document (optionnel)</Label>
                  <div className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-accent/50 transition-colors">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                      id="photo-upload"
                    />
                    <label htmlFor="photo-upload" className="cursor-pointer">
                      {uploadedFile ? (
                        <div className="flex items-center justify-center gap-2 text-[#10B981]">
                          <Check className="w-5 h-5" />
                          <span>{uploadedFile.name}</span>
                        </div>
                      ) : (
                        <>
                          <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                          <p className="text-sm text-muted-foreground">
                            Cliquez ou glissez une photo ici
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            PNG, JPG jusqu&apos;à 5MB
                          </p>
                        </>
                      )}
                    </label>
                  </div>
                </div>
              </div>

              <Button 
                type="submit" 
                size="lg" 
                className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                disabled={!selectedType || isLoading}
              >
                {isLoading ? "Enregistrement..." : "Continuer vers le paiement"}
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </form>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  )
}
