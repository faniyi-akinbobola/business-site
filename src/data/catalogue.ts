/**
 * Single sample catalogue shared by the public site, demo adapter and
 * supabase/seed.sql. SAMPLE CONTENT: replace with Tiffe's real services,
 * prices and durations before launch. When Supabase is configured the
 * database catalogue is authoritative; this mirrors the seed.
 */
export type CategorySlug = "hair" | "makeup";
import { SAMPLE_IMAGES } from "@/data/sample-images";

export interface AddOn {
  slug: string;
  name: string;
  priceKobo: number;
  extraMinutes: number;
}

export interface Service {
  slug: string;
  category: CategorySlug;
  name: string;
  tagline: string;
  description: string;
  includes: string[];
  priceKobo: number;
  durationMinutes: number;
  prepBufferMinutes: number;
  cleanupBufferMinutes: number;
  depositType: "percentage" | "fixed";
  depositValue: number;
  isActive?: boolean;
  imageUrl?: string | null;
  preparationInstructions?: string;
  addOns: AddOn[];
}

export const CATEGORIES: Record<
  CategorySlug,
  { name: string; headline: string; intro: string }
> = {
  hair: {
    name: "Hair",
    headline: "Hair, considered.",
    intro:
      "Braids, silk presses and styling finished with intention, priced and timed upfront, so you know exactly what your appointment holds.",
  },
  makeup: {
    name: "Makeup",
    headline: "Makeup, composed.",
    intro:
      "Soft glam to full bridal, skin-first makeup that photographs beautifully and still looks like you in person.",
  },
};

export const SAMPLE_CATALOGUE: Service[] = [
  {
    slug: "sample-knotless-braids", category: "hair", name: "Knotless Braids",
    tagline: "Weightless, waist-length finish",
    description: "Medium knotless braids with a clean parting pattern and a soft, natural fall. Hair prep guidance is sent before your appointment.",
    includes: ["Consultation on length & size", "Neat parting pattern", "Finishing mousse & shine"],
    priceKobo: 4_500_000, durationMinutes: 240, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.hairBraids, depositType: "percentage", depositValue: 30,
    preparationInstructions: "Please arrive with hair washed, detangled and blow-dried straight, with no oils or leave-in products.",
    addOns: [
      { slug: "extra-length", name: "Extra length (bum length)", priceKobo: 1_000_000, extraMinutes: 45 },
      { slug: "curly-ends", name: "Curly ends", priceKobo: 500_000, extraMinutes: 20 },
    ],
  },
  {
    slug: "sample-silk-press", category: "hair", name: "Silk Press",
    tagline: "Glass shine, movement intact",
    description: "A smoothing silk press that keeps your hair's health first, cleanse, deep condition, blow-out and a feather-light press.",
    includes: ["Cleanse & deep condition", "Blow-out", "Press & wrap finish"],
    priceKobo: 2_500_000, durationMinutes: 120, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.studio, depositType: "percentage", depositValue: 30,
    preparationInstructions: "Please arrive with hair detangled and free of heavy oils so the cleanse can do its work.",
    addOns: [{ slug: "trim", name: "Precision trim", priceKobo: 500_000, extraMinutes: 20 }],
  },
  {
    slug: "sample-wig-install", category: "hair", name: "Wig Install",
    tagline: "Melted lace, natural hairline",
    description: "Frontal or closure install with a customised hairline, bleached knots touch-up and styling of your choice.",
    includes: ["Braid-down base", "Lace melt & baby hairs", "Style finish"],
    priceKobo: 3_500_000, durationMinutes: 150, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.hairBraids, depositType: "percentage", depositValue: 30,
    preparationInstructions: "Please bring your wig clean and dry, and arrive with your natural hair washed and ready to braid down.",
    addOns: [{ slug: "wig-revamp", name: "Wig revamp & wash", priceKobo: 1_500_000, extraMinutes: 40 }],
  },
  {
    slug: "sample-natural-styling", category: "hair", name: "Natural Hair Styling",
    tagline: "Twist-outs, updos & occasion styles",
    description: "Styling for natural hair, defined twist-outs, elegant updos and occasion looks tailored to your texture.",
    includes: ["Texture consultation", "Moisture prep", "Style & set"],
    priceKobo: 2_000_000, durationMinutes: 105, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.studio, depositType: "percentage", depositValue: 30, addOns: [],
    preparationInstructions: "Please arrive with hair washed and detangled, or add a note when booking if you need a wash included.",
  },
  {
    slug: "sample-soft-glam", category: "makeup", name: "Soft Glam",
    tagline: "Skin-first, softly defined",
    description: "The signature look: luminous skin, soft definition and lashes that lift without overpowering. Perfect for events and photos.",
    includes: ["Skin prep", "Lashes included", "Touch-up guidance"],
    priceKobo: 3_000_000, durationMinutes: 90, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.heroGlam, depositType: "percentage", depositValue: 30,
    preparationInstructions: "Please arrive with a clean, moisturised face and no makeup, so skin prep can start straight away.",
    addOns: [{ slug: "extra-lashes", name: "Luxury mink lashes", priceKobo: 500_000, extraMinutes: 0 }],
  },
  {
    slug: "sample-bridal-glam", category: "makeup", name: "Bridal Glam",
    tagline: "Timeless, tear-proof, camera-ready",
    description: "Bridal makeup built to last from first look to last dance, with a pre-wedding consultation to lock in your look.",
    includes: ["Pre-wedding consultation", "Luxury lashes", "Touch-up kit"],
    priceKobo: 8_000_000, durationMinutes: 150, prepBufferMinutes: 15, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.makeupBridal, depositType: "percentage", depositValue: 30,
    preparationInstructions: "Please arrive with a clean, moisturised face. Bring inspiration photos and your veil or hair accessories if you would like them fitted.",
    addOns: [{ slug: "bridal-party", name: "Each additional bridesmaid", priceKobo: 2_500_000, extraMinutes: 60 }],
  },
  {
    slug: "sample-full-glam", category: "makeup", name: "Full Glam",
    tagline: "Bold eyes, sculpted finish",
    description: "Full-coverage glam with dramatic eyes and a sculpted, polished finish for nights that call for it.",
    includes: ["Skin prep", "Lashes included", "Setting for longevity"],
    priceKobo: 4_000_000, durationMinutes: 105, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.heroGlam, depositType: "percentage", depositValue: 30, addOns: [],
    preparationInstructions: "Please arrive with a clean, moisturised face and no makeup.",
  },
  {
    slug: "sample-photoshoot-makeup", category: "makeup", name: "Photoshoot Makeup",
    tagline: "Made for the lens",
    description: "Makeup calibrated for studio light and camera, balanced tones, controlled shine and detail that reads on screen.",
    includes: ["Lighting-aware finish", "Lashes included", "On-set touch-up tips"],
    priceKobo: 3_500_000, durationMinutes: 90, prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    imageUrl: SAMPLE_IMAGES.makeupBridal, depositType: "percentage", depositValue: 30, addOns: [],
    preparationInstructions: "Please arrive with a clean, moisturised face and bring your shoot wardrobe or mood board if you have one.",
  },
];

export const BUSINESS = {
  name: "Tiffe Beauty Studio",
  owner: "Tiffe",
  tagline: "Hair & Makeup, composed.",
  // Sample hours, confirm with Tiffe.
  hours: { open: "09:00", close: "18:00", closedDays: [0] as number[], label: "Monday – Saturday, 9am – 6pm (sample hours)" },
  locationLabel: "Studio location to be confirmed",
  depositPercent: 30,
  cancellation: "Free cancellation or one free reschedule up to 48 hours before your appointment. If you cancel or reschedule within 48 hours of your appointment, the deposit is kept by the studio and is not refunded. (Sample policy, to be confirmed by Tiffe.)",
};
