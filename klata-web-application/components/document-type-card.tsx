"use client"

import { cn } from "@/lib/utils"
import { CreditCard, IdCard, Car, BookOpen } from "lucide-react"

export type DocumentType = "cni" | "passeport" | "permis" | "carte-bancaire"

interface DocumentTypeCardProps {
  type: DocumentType
  selected?: boolean
  onClick?: () => void
  size?: "sm" | "md" | "lg"
}

const documentTypes = {
  cni: {
    label: "CNI",
    fullLabel: "Carte Nationale d'Identité",
    icon: IdCard,
  },
  passeport: {
    label: "Passeport",
    fullLabel: "Passeport",
    icon: BookOpen,
  },
  permis: {
    label: "Permis",
    fullLabel: "Permis de conduire",
    icon: Car,
  },
  "carte-bancaire": {
    label: "Carte bancaire",
    fullLabel: "Carte bancaire",
    icon: CreditCard,
  },
}

export function DocumentTypeCard({ type, selected, onClick, size = "md" }: DocumentTypeCardProps) {
  const doc = documentTypes[type]
  const Icon = doc.icon

  const sizeClasses = {
    sm: "p-3 gap-2",
    md: "p-4 gap-3",
    lg: "p-6 gap-4",
  }

  const iconSizes = {
    sm: "w-6 h-6",
    md: "w-8 h-8",
    lg: "w-10 h-10",
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-center rounded-xl border-2 transition-all",
        sizeClasses[size],
        selected
          ? "border-accent bg-accent/10 text-accent"
          : "border-border bg-card hover:border-accent/50 text-foreground"
      )}
    >
      <Icon className={cn(iconSizes[size], selected ? "text-accent" : "text-primary")} />
      <span className={cn("font-medium text-center", size === "sm" ? "text-xs" : "text-sm")}>
        {size === "lg" ? doc.fullLabel : doc.label}
      </span>
    </button>
  )
}

export function DocumentTypeSelector({
  value,
  onChange,
  size = "md",
}: {
  value?: DocumentType
  onChange: (type: DocumentType) => void
  size?: "sm" | "md" | "lg"
}) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {(Object.keys(documentTypes) as DocumentType[]).map((type) => (
        <DocumentTypeCard
          key={type}
          type={type}
          selected={value === type}
          onClick={() => onChange(type)}
          size={size}
        />
      ))}
    </div>
  )
}
