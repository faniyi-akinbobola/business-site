import { NextResponse, type NextRequest } from "next/server";
import { isSetupRequired } from "@/lib/mode";

/**
 * Production guard: if a production build runs without Supabase
 * configuration, demo/sample data must never be served. APIs return
 * 503 setup_required; pages pass through only so /admin/login can show
 * the setup-required notice (public pages render sample catalogue copy
 * but every booking/payment/admin API is closed).
 */
export function middleware(request: NextRequest) {
  if (isSetupRequired() && request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "setup_required" }, { status: 503 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/api/:path*"] };
