/**
 * Icônes Hugeicons (trait fin) avec les mêmes noms que les icônes Lucide qu'elles remplacent :
 * il suffit de changer l'import pour passer d'une bibliothèque à l'autre.
 */
import { HugeiconsIcon, type HugeiconsIconProps } from '@hugeicons/react';
import {
  ArrowDownLeft01Icon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  BankIcon,
  Calendar03Icon,
  Car01Icon,
  CreditCardIcon,
  IdIcon,
  LicenseIcon,
  PassportIcon,
  UserIdVerificationIcon,
  Calendar04Icon,
  Camera01Icon,
  Cancel01Icon,
  CheckmarkBadge01Icon,
  Coins01Icon,
  Delete02Icon,
  FavouriteIcon,
  File01Icon,
  FileSearchIcon,
  FileUnknownIcon,
  FileValidationIcon,
  Home09Icon,
  HourglassIcon,
  InboxIcon,
  LegalDocument01Icon,
  Logout01Icon,
  Settings01Icon,
  Location01Icon,
  MessageMultiple01Icon,
  Notification01Icon,
  PencilEdit02Icon,
  Search01Icon,
  SecurityCheckIcon,
  SmartPhone01Icon,
  SparklesIcon,
  StarIcon,
  Tick02Icon,
  UserIcon,
  UserRemove01Icon,
  ViewOffSlashIcon,
  Wallet01Icon,
  Wallet02Icon,
} from '@hugeicons/core-free-icons';

type Svg = HugeiconsIconProps['icon'];
export type IconeProps = Omit<HugeiconsIconProps, 'icon'>;

const icone = (svg: Svg, nom: string) => {
  const Icone = ({ strokeWidth = 1.6, ...props }: IconeProps) => (
    <HugeiconsIcon icon={svg} strokeWidth={strokeWidth} {...props} />
  );
  Icone.displayName = nom;
  return Icone;
};

// Types de document
export const DocCni = icone(IdIcon, 'DocCni');
export const DocPassport = icone(PassportIcon, 'DocPassport');
export const DocPermis = icone(LicenseIcon, 'DocPermis');
export const DocCarteBancaire = icone(CreditCardIcon, 'DocCarteBancaire');
export const DocAttestation = icone(UserIdVerificationIcon, 'DocAttestation');
export const DocCarteGrise = icone(Car01Icon, 'DocCarteGrise');

export const ArrowLeft = icone(ArrowLeft02Icon, 'ArrowLeft');
export const ArrowRight = icone(ArrowRight02Icon, 'ArrowRight');
export const ArrowDownLeft = icone(ArrowDownLeft01Icon, 'ArrowDownLeft');
export const ArrowUpRight = icone(ArrowUpRight01Icon, 'ArrowUpRight');
export const BadgeCheck = icone(CheckmarkBadge01Icon, 'BadgeCheck');
export const BellRing = icone(Notification01Icon, 'BellRing');
export const CalendarClock = icone(Calendar04Icon, 'CalendarClock');
export const CalendarDays = icone(Calendar03Icon, 'CalendarDays');
export const Camera = icone(Camera01Icon, 'Camera');
export const Check = icone(Tick02Icon, 'Check');
export const ChevronRight = icone(ArrowRight01Icon, 'ChevronRight');
export const Coins = icone(Coins01Icon, 'Coins');
export const EyeOff = icone(ViewOffSlashIcon, 'EyeOff');
export const FileQuestionMark = icone(FileUnknownIcon, 'FileQuestionMark');
export const FileSearch = icone(FileSearchIcon, 'FileSearch');
export const FileText = icone(File01Icon, 'FileText');
export const HandHeart = icone(FavouriteIcon, 'HandHeart');
export const HandHelping = icone(FileValidationIcon, 'HandHelping');
export const Home = icone(Home09Icon, 'Home');
export const Hourglass = icone(HourglassIcon, 'Hourglass');
export const Inbox = icone(InboxIcon, 'Inbox');
export const Landmark = icone(BankIcon, 'Landmark');
export const LogOut = icone(Logout01Icon, 'LogOut');
export const MapPin = icone(Location01Icon, 'MapPin');
export const MessagesSquare = icone(MessageMultiple01Icon, 'MessagesSquare');
export const Pencil = icone(PencilEdit02Icon, 'Pencil');
export const ScrollText = icone(LegalDocument01Icon, 'ScrollText');
export const Search = icone(Search01Icon, 'Search');
export const Settings = icone(Settings01Icon, 'Settings');
export const ShieldCheck = icone(SecurityCheckIcon, 'ShieldCheck');
export const Smartphone = icone(SmartPhone01Icon, 'Smartphone');
export const Sparkles = icone(SparklesIcon, 'Sparkles');
export const Star = icone(StarIcon, 'Star');
export const Trash2 = icone(Delete02Icon, 'Trash2');
export const UserRound = icone(UserIcon, 'UserRound');
export const UserX = icone(UserRemove01Icon, 'UserX');
export const Wallet = icone(Wallet01Icon, 'Wallet');
export const WalletMinimal = icone(Wallet02Icon, 'WalletMinimal');
export const X = icone(Cancel01Icon, 'X');
