import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { 
  IdCard, 
  BookOpen, 
  Car, 
  CreditCard, 
  Search, 
  Bell, 
  Handshake,
  MapPin,
  FileText,
  Users
} from "lucide-react"

const documentTypes = [
  { icon: IdCard, label: "CNI", description: "Carte Nationale d'Identité" },
  { icon: BookOpen, label: "Passeport", description: "Passeport biométrique" },
  { icon: Car, label: "Permis", description: "Permis de conduire" },
  { icon: CreditCard, label: "Carte bancaire", description: "Visa, Mastercard..." },
]

const steps = [
  {
    icon: Search,
    title: "Déclarez",
    description: "Signalez votre document perdu ou trouvé en quelques clics",
  },
  {
    icon: Bell,
    title: "Soyez alerté",
    description: "Recevez une notification dès qu'une correspondance est trouvée",
  },
  {
    icon: Handshake,
    title: "Récupérez",
    description: "Échangez votre document en toute sécurité au commissariat",
  },
]

const stats = [
  { icon: FileText, value: "12,450+", label: "Documents retrouvés" },
  { icon: Users, value: "45,000+", label: "Déclarations" },
  { icon: MapPin, value: "35+", label: "Villes couvertes" },
]

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-16 md:py-24 px-4">
          <div className="container mx-auto text-center">
            <h1 className="text-3xl md:text-5xl font-bold text-foreground mb-4 text-balance">
              Vous avez perdu un document officiel ?
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto text-pretty">
              Quelqu&apos;un l&apos;a peut-être trouvé sur KLATA
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button asChild size="lg" className="bg-accent hover:bg-accent/90 text-accent-foreground text-lg px-8 py-6">
                <Link href="/rechercher">J&apos;ai perdu un document</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-primary text-primary hover:bg-primary hover:text-primary-foreground text-lg px-8 py-6">
                <Link href="/declarer/decouverte">J&apos;ai trouvé un document</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Document Types Section */}
        <section className="py-12 px-4 bg-card">
          <div className="container mx-auto">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-8">
              Types de documents pris en charge
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 max-w-4xl mx-auto">
              {documentTypes.map((doc) => (
                <Card key={doc.label} className="p-6 text-center hover:border-accent transition-colors cursor-pointer">
                  <doc.icon className="w-12 h-12 mx-auto mb-3 text-primary" />
                  <h3 className="font-semibold text-foreground">{doc.label}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{doc.description}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="comment-ca-marche" className="py-16 px-4">
          <div className="container mx-auto">
            <h2 className="text-2xl md:text-3xl font-bold text-center mb-12">
              Comment ça marche ?
            </h2>
            <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
              {steps.map((step, index) => (
                <div key={step.title} className="text-center">
                  <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent/10 mb-4">
                    <step.icon className="w-8 h-8 text-accent" />
                    <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center">
                      {index + 1}
                    </span>
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{step.title}</h3>
                  <p className="text-muted-foreground">{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Stats Section */}
        <section className="py-16 px-4 bg-primary text-primary-foreground">
          <div className="container mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto text-center">
              {stats.map((stat) => (
                <div key={stat.label}>
                  <stat.icon className="w-10 h-10 mx-auto mb-3 opacity-80" />
                  <p className="text-3xl md:text-4xl font-bold mb-1">{stat.value}</p>
                  <p className="text-primary-foreground/80">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Payment Methods Section */}
        <section className="py-12 px-4 bg-card">
          <div className="container mx-auto text-center">
            <h2 className="text-xl font-semibold mb-6 text-muted-foreground">
              Moyens de paiement acceptés
            </h2>
            <div className="flex flex-wrap justify-center gap-6 md:gap-10">
              <div className="flex items-center gap-2 bg-[#FF6600] text-white px-4 py-2 rounded-lg">
                <span className="font-bold">Orange</span>
                <span className="text-sm">Money</span>
              </div>
              <div className="flex items-center gap-2 bg-[#FFCC00] text-black px-4 py-2 rounded-lg">
                <span className="font-bold">MTN</span>
                <span className="text-sm">MoMo</span>
              </div>
              <div className="flex items-center gap-2 bg-[#1A1F71] text-white px-4 py-2 rounded-lg">
                <span className="font-bold">VISA</span>
              </div>
              <div className="flex items-center gap-2 bg-[#EB001B] text-white px-4 py-2 rounded-lg">
                <span className="font-bold">Mastercard</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
