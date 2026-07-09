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
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { Phone, ArrowLeft, RefreshCw } from "lucide-react"
import { apiRequest, setAuthToken, setRefreshToken, setUserType } from "@/lib/api"
import { toast } from "sonner"

export default function AuthPage() {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2>(1)
  const [userType, setUserType] = useState<"inventeur" | "perdant">("perdant")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [otp, setOtp] = useState("")
  const [timeLeft, setTimeLeft] = useState(299) // 4:59
  const [isLoading, setIsLoading] = useState(false)

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, "0")}`
  }

  const handleSendOTP = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setIsLoading(true)

    const rawPhone = phoneNumber.replace(/\s+/g, "")
    const fullPhone = `+225${rawPhone}`

    try {
      const response = await apiRequest("/compte/otp/envoyer/", {
        method: "POST",
        body: JSON.stringify({
          telephone: fullPhone,
          type_compte: userType.toUpperCase(),
        }),
      })

      toast.success("Code OTP envoyé !")

      // Affichage du code en debug si renvoyé
      if (response && response.otp) {
        toast.info(`[DEBUG] Votre code OTP de test est : ${response.otp}`, {
          duration: 10000,
        })
      }

      setStep(2)
      setTimeLeft(299)

      const timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } catch (error: any) {
      toast.error(error.message || "Impossible d'envoyer le code OTP.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    const rawPhone = phoneNumber.replace(/\s+/g, "")
    const fullPhone = `+225${rawPhone}`

    try {
      const response = await apiRequest("/compte/otp/verifier/", {
        method: "POST",
        body: JSON.stringify({
          telephone: fullPhone,
          otp_code: otp,
        }),
      })

      setAuthToken(response.access)
      setRefreshToken(response.refresh)
      setUserType(response.type_compte)

      toast.success("Connexion réussie !")
      router.push("/dashboard")
    } catch (error: any) {
      toast.error(error.message || "Code OTP invalide.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleResendOTP = () => {
    setOtp("")
    handleSendOTP()
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      
      <main className="flex-1 py-8 px-4">
        <div className="container mx-auto max-w-md">
          {step === 1 ? (
            <>
              <div className="text-center mb-8">
                <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
                  Connexion / Inscription
                </h1>
                <p className="text-muted-foreground">
                  Entrez votre numéro de téléphone pour continuer
                </p>
              </div>

              <Card className="p-6">
                <form onSubmit={handleSendOTP} className="space-y-6">
                  {/* User Type */}
                  <div className="space-y-3">
                    <Label className="text-base font-semibold">Vous êtes :</Label>
                    <RadioGroup
                      value={userType}
                      onValueChange={(value) => setUserType(value as "inventeur" | "perdant")}
                      className="grid grid-cols-2 gap-4"
                    >
                      <Label
                        htmlFor="inventeur"
                        className={`flex items-center justify-center gap-2 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                          userType === "inventeur"
                            ? "border-accent bg-accent/10"
                            : "border-border hover:border-accent/50"
                        }`}
                      >
                        <RadioGroupItem value="inventeur" id="inventeur" className="sr-only" />
                        <span className={userType === "inventeur" ? "text-accent font-medium" : ""}>
                          Je suis un Inventeur
                        </span>
                      </Label>
                      <Label
                        htmlFor="perdant"
                        className={`flex items-center justify-center gap-2 p-4 rounded-lg border-2 cursor-pointer transition-colors ${
                          userType === "perdant"
                            ? "border-accent bg-accent/10"
                            : "border-border hover:border-accent/50"
                        }`}
                      >
                        <RadioGroupItem value="perdant" id="perdant" className="sr-only" />
                        <span className={userType === "perdant" ? "text-accent font-medium" : ""}>
                          Je suis un Perdant
                        </span>
                      </Label>
                    </RadioGroup>
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-2">
                    <Label htmlFor="phone">Numéro de téléphone</Label>
                    <div className="flex gap-2">
                      <div className="flex items-center gap-2 px-3 bg-muted border border-input rounded-lg">
                        <span className="text-sm font-medium">+225</span>
                      </div>
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="07 00 00 00 00"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        className="flex-1"
                        required
                      />
                    </div>
                  </div>

                  <Button 
                    type="submit" 
                    size="lg" 
                    className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                    disabled={!phoneNumber || isLoading}
                  >
                    <Phone className="w-5 h-5 mr-2" />
                    {isLoading ? "Envoi..." : "Recevoir mon code OTP"}
                  </Button>

                  <p className="text-sm text-center text-muted-foreground">
                    Un SMS vous sera envoyé pour vérifier votre numéro
                  </p>
                </form>
              </Card>
            </>
          ) : (
            <>
              <div className="text-center mb-8">
                <button
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground mb-4"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Retour
                </button>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
                  Entrez votre code
                </h1>
                <p className="text-muted-foreground">
                  Un code à 6 chiffres a été envoyé au +225 {phoneNumber}
                </p>
              </div>

              <Card className="p-6">
                <form onSubmit={handleVerifyOTP} className="space-y-6">
                  {/* OTP Input */}
                  <div className="flex justify-center">
                    <InputOTP
                      maxLength={6}
                      value={otp}
                      onChange={setOtp}
                    >
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                        <InputOTPSlot index={3} />
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>

                  {/* Timer */}
                  <p className="text-center text-muted-foreground">
                    Code valide pendant{" "}
                    <span className={timeLeft < 60 ? "text-destructive font-medium" : "font-medium"}>
                      {formatTime(timeLeft)}
                    </span>
                  </p>

                  <Button 
                    type="submit" 
                    size="lg" 
                    className="w-full bg-accent hover:bg-accent/90 text-accent-foreground"
                    disabled={otp.length !== 6 || isLoading}
                  >
                    {isLoading ? "Vérification..." : "Vérifier mon code"}
                  </Button>

                  <button
                    type="button"
                    onClick={handleResendOTP}
                    className="w-full flex items-center justify-center gap-2 text-primary hover:text-accent transition-colors"
                    disabled={timeLeft > 0}
                  >
                    <RefreshCw className="w-4 h-4" />
                    Renvoyer le code
                  </button>
                </form>
              </Card>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}
