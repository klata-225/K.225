"use client"

import { useState } from "react"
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
  MapPin, 
  Calendar,
  CheckCircle,
  Clock,
  XCircle,
  Eye
} from "lucide-react"

const declarations = [
  {
    id: 1,
    type: "cni",
    icon: IdCard,
    status: "correspondance",
    statusLabel: "Correspondance trouvée",
    date: "15 Jan 2024",
    location: "Cocody, Abidjan",
    name: "KOUASSI Aya Marie",
  },
  {
    id: 2,
    type: "passeport",
    icon: BookOpen,
    status: "attente",
    statusLabel: "En attente",
    date: "10 Jan 2024",
    location: "Plateau, Abidjan",
    name: "KONE Ibrahim",
  },
  {
    id: 3,
    type: "permis",
    icon: Car,
    status: "confirme",
    statusLabel: "Confirmé",
    date: "5 Jan 2024",
    location: "Yopougon, Abidjan",
    name: "TRAORE Fatou",
  },
  {
    id: 4,
    type: "cni",
    icon: IdCard,
    status: "cloture",
    statusLabel: "Clôturé",
    date: "28 Dec 2023",
    location: "Marcory, Abidjan",
    name: "DIALLO Moussa",
  },
]

const notifications = [
  {
    id: 1,
    title: "Correspondance trouvée !",
    message: "Un document correspondant à votre recherche a été trouvé.",
    time: "Il y a 2 heures",
    unread: true,
    icon: CheckCircle,
    iconColor: "text-[#10B981]",
  },
  {
    id: 2,
    title: "Vérification en attente",
    message: "L'inventeur doit confirmer que c'est bien votre document.",
    time: "Il y a 5 heures",
    unread: true,
    icon: Clock,
    iconColor: "text-[#F59E0B]",
  },
  {
    id: 3,
    title: "Échange confirmé",
    message: "Le rendez-vous au commissariat a été fixé.",
    time: "Hier",
    unread: false,
    icon: CheckCircle,
    iconColor: "text-primary",
  },
  {
    id: 4,
    title: "Déclaration expirée",
    message: "Votre déclaration de passeport a expiré après 30 jours.",
    time: "Il y a 3 jours",
    unread: false,
    icon: XCircle,
    iconColor: "text-muted-foreground",
  },
]

const statusColors: Record<string, string> = {
  attente: "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20",
  correspondance: "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20",
  confirme: "bg-primary/10 text-primary border-primary/20",
  cloture: "bg-muted text-muted-foreground border-muted",
}

export default function DashboardPage() {
  const [unreadCount] = useState(2)
  const userName = "Aya"
  const userType = "PERDANT"

  const markAllAsRead = () => {
    // Handle mark all as read
  }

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
              {declarations.map((declaration) => (
                <Card key={declaration.id} className="p-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                      <declaration.icon className="w-6 h-6 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <p className="font-semibold text-foreground truncate">
                            {declaration.name}
                          </p>
                          <Badge 
                            variant="outline" 
                            className={`text-xs mt-1 ${statusColors[declaration.status]}`}
                          >
                            {declaration.statusLabel}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          {declaration.date}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="w-4 h-4" />
                          {declaration.location}
                        </span>
                      </div>
                    </div>
                    {declaration.status === "correspondance" && (
                      <Button asChild size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground flex-shrink-0">
                        <Link href="/verification">
                          <Eye className="w-4 h-4 mr-1" />
                          Voir
                        </Link>
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </TabsContent>

            {/* Notifications Tab */}
            <TabsContent value="notifications" className="space-y-4">
              <div className="flex justify-end">
                <Button variant="ghost" size="sm" onClick={markAllAsRead}>
                  Tout marquer comme lu
                </Button>
              </div>
              {notifications.map((notification) => (
                <Card 
                  key={notification.id} 
                  className={`p-4 ${notification.unread ? "border-accent/50 bg-accent/5" : ""}`}
                >
                  <div className="flex items-start gap-3">
                    {notification.unread && (
                      <div className="w-2 h-2 rounded-full bg-accent flex-shrink-0 mt-2" />
                    )}
                    <notification.icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${notification.iconColor}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`font-medium ${notification.unread ? "text-foreground" : "text-muted-foreground"}`}>
                        {notification.title}
                      </p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {notification.message}
                      </p>
                      <p className="text-xs text-muted-foreground mt-2">
                        {notification.time}
                      </p>
                    </div>
                  </div>
                </Card>
              ))}
            </TabsContent>
          </Tabs>
        </div>
      </main>

      <Footer />
    </div>
  )
}
