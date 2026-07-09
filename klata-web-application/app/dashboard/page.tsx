"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { 
  Bell, 
  IdCard, 
  BookOpen, 
  Car, 
  CreditCard,
  MapPin, 
  Calendar,
  CheckCircle,
  Clock,
  XCircle,
  Eye
} from "lucide-react"
import { apiRequest, getUserType } from "@/lib/api"
import { toast } from "sonner"

const statusColors: Record<string, string> = {
  attente: "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20",
  correspondance: "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20",
  confirme: "bg-primary/10 text-primary border-primary/20",
  cloture: "bg-muted text-muted-foreground border-muted",
}

export default function DashboardPage() {
  const [declarations, setDeclarations] = useState<any[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [userType, setUserTypeState] = useState<string>("PERDANT")
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const type = getUserType() || "PERDANT"
    setUserTypeState(type)

    const fetchData = async () => {
      try {
        const endpoint = type === "INVENTEUR" ? "/document/decouvertes/" : "/document/pertes/"
        const decsResponse = await apiRequest(endpoint)
        const decs = Array.isArray(decsResponse) ? decsResponse : (decsResponse.results || [])
        setDeclarations(decs)

        const notifsResponse = await apiRequest("/notification/")
        const notifs = Array.isArray(notifsResponse) ? notifsResponse : (notifsResponse.results || [])
        setNotifications(notifs)

        const unread = notifs.filter((n: any) => !n.is_read).length
        setUnreadCount(unread)
      } catch (error) {
        console.error("Erreur de chargement du dashboard :", error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchData()
  }, [])

  const markAllAsRead = async () => {
    try {
      await apiRequest("/notification/tout_marquer_lu/", { method: "POST" })
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
      setUnreadCount(0)
      toast.success("Toutes les notifications ont été marquées comme lues.")
    } catch (error: any) {
      toast.error(error.message || "Erreur de mise à jour.")
    }
  }

  const getIcon = (typeCode: string) => {
    switch (typeCode?.toUpperCase()) {
      case "CNI": return IdCard
      case "PASSEPORT": return BookOpen
      case "PERMIS": return Car
      case "CARTE_BANCAIRE": return CreditCard
      default: return IdCard
    }
  }

  const getStatusInfo = (status: string, isInventeur: boolean) => {
    if (isInventeur) {
      switch (status) {
        case "en_attente": return { label: "En attente de correspondance", color: "attente" }
        case "matche": return { label: "Correspondance trouvée", color: "correspondance" }
        case "cloture": return { label: "Clôturé", color: "cloture" }
        default: return { label: status, color: "cloture" }
      }
    } else {
      switch (status) {
        case "en_recherche": return { label: "En recherche de correspondance", color: "attente" }
        case "match_trouve": return { label: "Correspondance trouvée", color: "correspondance" }
        case "en_verification": return { label: "En vérification", color: "confirme" }
        case "confirme": return { label: "Confirmé", color: "confirme" }
        case "cloture": return { label: "Clôturé", color: "cloture" }
        default: return { label: status, color: "cloture" }
      }
    }
  }

  const getNotifIconInfo = (typeNotif: string) => {
    switch (typeNotif) {
      case "MATCH": return { icon: CheckCircle, color: "text-[#10B981]" }
      case "SEQUESTRE": return { icon: Clock, color: "text-[#F59E0B]" }
      case "RDV": return { icon: Clock, color: "text-[#F59E0B]" }
      case "PAIEMENT": case "CONFIRMATION": case "LIBERATION":
        return { icon: CheckCircle, color: "text-primary" }
      default:
        return { icon: Bell, color: "text-muted-foreground" }
    }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/A"
    try {
      const d = new Date(dateStr)
      return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })
    } catch {
      return dateStr
    }
  }

  const userName = userType === "INVENTEUR" ? "Inventeur" : "Perdant"


  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-3xl">
          {/* Welcome Header */}
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                Bonjour, {userName} !
              </h1>
              <p className="text-muted-foreground">
                <Badge variant="outline" className="mt-1 text-xs">
                  {userType}
                </Badge>
              </p>
            </div>
            <button className="relative p-2 rounded-full hover:bg-muted transition-colors">
              <Bell className="w-6 h-6 text-foreground" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-accent text-accent-foreground text-xs font-bold rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="declarations" className="space-y-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="declarations">Mes déclarations</TabsTrigger>
              <TabsTrigger value="notifications" className="relative">
                Notifications
                {unreadCount > 0 && (
                  <span className="ml-2 w-5 h-5 bg-accent text-accent-foreground text-xs font-bold rounded-full inline-flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>

            {/* Declarations Tab */}
            <TabsContent value="declarations" className="space-y-4">
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">Chargement des déclarations...</div>
              ) : declarations.length === 0 ? (
                <div className="text-center py-12 border border-dashed rounded-lg">
                  <p className="text-muted-foreground">Aucune déclaration enregistrée pour le moment.</p>
                  <Button asChild className="mt-4 bg-accent hover:bg-accent/90 text-accent-foreground">
                    <Link href={userType === "INVENTEUR" ? "/declarer/decouverte" : "/rechercher"}>
                      Créer une déclaration
                    </Link>
                  </Button>
                </div>
              ) : (
                declarations.map((declaration) => {
                  const IconComp = getIcon(declaration.type_document_detail?.nom)
                  const name = declaration.nom_proprietaire || declaration.nom_sur_document
                  const statusInfo = getStatusInfo(declaration.statut, userType === "INVENTEUR")
                  const dateStr = formatDate(declaration.date_perte || declaration.date_decouverte)
                  const location = declaration.lieu_perte || declaration.lieu_decouverte

                  return (
                    <Card key={declaration.id} className="p-4">
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <IconComp className="w-6 h-6 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div>
                              <p className="font-semibold text-foreground truncate">
                                {name}
                              </p>
                              <Badge 
                                variant="outline" 
                                className={`text-xs mt-1 ${statusColors[statusInfo.color] || "bg-muted text-muted-foreground"}`}
                              >
                                {statusInfo.label}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              {dateStr}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-4 h-4" />
                              {location}
                            </span>
                          </div>
                        </div>
                        {(declaration.statut === "match_trouve" || declaration.statut === "matche") && (
                          <Button asChild size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground flex-shrink-0">
                            <Link href={`/verification?id=${declaration.id}`}>
                              <Eye className="w-4 h-4 mr-1" />
                              Vérifier
                            </Link>
                          </Button>
                        )}
                        {(declaration.statut === "en_verification" || declaration.statut === "confirme") && (
                          <Button asChild size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground flex-shrink-0">
                            <Link href={`/rendez-vous?id=${declaration.id}`}>
                              <Eye className="w-4 h-4 mr-1" />
                              Rendez-vous
                            </Link>
                          </Button>
                        )}
                      </div>
                    </Card>
                  )
                })
              )}
            </TabsContent>

            {/* Notifications Tab */}
            <TabsContent value="notifications" className="space-y-4">
              <div className="flex justify-end">
                <Button variant="ghost" size="sm" onClick={markAllAsRead} disabled={unreadCount === 0}>
                  Tout marquer comme lu
                </Button>
              </div>
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">Chargement des notifications...</div>
              ) : notifications.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  Aucune notification pour le moment.
                </div>
              ) : (
                notifications.map((notification) => {
                  const notifInfo = getNotifIconInfo(notification.type_notif)
                  const NotifIcon = notifInfo.icon

                  return (
                    <Card 
                      key={notification.id} 
                      className={`p-4 ${!notification.is_read ? "border-accent/50 bg-accent/5" : ""}`}
                    >
                      <div className="flex items-start gap-3">
                        {!notification.is_read && (
                          <div className="w-2 h-2 rounded-full bg-accent flex-shrink-0 mt-2" />
                        )}
                        <NotifIcon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${notifInfo.color}`} />
                        <div className="flex-1 min-w-0">
                          <p className={`font-medium ${!notification.is_read ? "text-foreground" : "text-muted-foreground"}`}>
                            {notification.titre}
                          </p>
                          <p className="text-sm text-muted-foreground mt-0.5">
                            {notification.message}
                          </p>
                          <p className="text-xs text-muted-foreground mt-2">
                            {formatDate(notification.created_at)}
                          </p>
                        </div>
                      </div>
                    </Card>
                  )
                })
              )}
            </TabsContent>
          </Tabs>
        </div>
      </main>

      <Footer />
    </div>
  )
}
