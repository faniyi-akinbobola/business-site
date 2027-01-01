import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/mode";
import { demoServices } from "@/features/demo/store";
import { SAMPLE_CATALOGUE } from "@/data/catalogue";

export const runtime = "nodejs";
export async function GET() {
  return NextResponse.json({
    mode: isDemoMode() ? "demo" : "live",
    sample: true,
    services: isDemoMode() ? demoServices() : SAMPLE_CATALOGUE,
  });
}
