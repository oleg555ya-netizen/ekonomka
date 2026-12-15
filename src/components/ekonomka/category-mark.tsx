import { Backpack, Briefcase, Car, Coffee, CreditCard, Dumbbell, Ellipsis, Flower2, Gift, Hammer, HandHeart, HeartPulse, House, Laptop, Landmark, Palette, PawPrint, PiggyBank, Plane, Shirt, ShoppingBasket, Smartphone, Sparkles, SprayCan, Utensils } from "lucide-react";
import { cn } from "@/lib/cn";

const ICONS = {
  basket: ShoppingBasket,
  spray: SprayCan,
  paw: PawPrint,
  spark: Sparkles,
  heart: HeartPulse,
  car: Car,
  house: House,
  phone: Smartphone,
  shirt: Shirt,
  dots: Ellipsis,
  dumbbell: Dumbbell,
  backpack: Backpack,
  laptop: Laptop,
  utensils: Utensils,
  coffee: Coffee,
  palette: Palette,
  gift: Gift,
  plane: Plane,
  flower: Flower2,
  hammer: Hammer,
  landmark: Landmark,
  card: CreditCard,
  piggy: PiggyBank,
  hands: HandHeart,
  briefcase: Briefcase,
} as const;

export function CategoryMark({ name, className }: { name?: string | null; className?: string }) {
  const Icon = ICONS[name as keyof typeof ICONS] ?? Ellipsis;
  return <Icon className={cn("size-5 shrink-0", className)} aria-hidden />;
}
