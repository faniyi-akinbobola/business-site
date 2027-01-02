import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isDemoMode, isSetupRequired } from "@/lib/mode";
import { issueLookupToken, verifyLookupToken } from "@/lib/lookup-token";
import { hasDemoAdminCookie, isAdminRole } from "@/lib/admin-auth";

const env = (over: Record<string, string>) => over as NodeJS.ProcessEnv;

describe("demo / production guard", () => {
  it("demo auto-enables in development unless DEMO_MODE=false", () => {
    expect(isDemoMode(env({ NODE_ENV: "development" }))).toBe(true);
    expect(isDemoMode(env({ NODE_ENV: "development", DEMO_MODE: "true" }))).toBe(true);
    expect(isDemoMode(env({ NODE_ENV: "development", DEMO_MODE: "false" }))).toBe(false);
  });
  it("demo does not run in production from DEMO_MODE alone", () => {
    expect(isDemoMode(env({ NODE_ENV: "production", DEMO_MODE: "true" }))).toBe(false);
    expect(isSetupRequired(env({ NODE_ENV: "production", DEMO_MODE: "true" }))).toBe(true);
  });
  it("preview branch demo admin requires explicit PREVIEW_DEMO_MODE", () => {
    const preview = env({ NODE_ENV: "production", PREVIEW_DEMO_MODE: "true" });
    expect(isDemoMode(preview)).toBe(true);
    expect(isSetupRequired(preview)).toBe(false);
  });
  it("configured Supabase disables demo and setup-required", () => {
    const live = env({
      NODE_ENV: "production", DEMO_MODE: "true",
      NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "key",
    });
    expect(isDemoMode(live)).toBe(false);
    expect(isSetupRequired(live)).toBe(false);
  });
});

describe("admin authorization helpers", () => {
  it("only owner/staff roles are admin", () => {
    expect(isAdminRole("owner")).toBe(true);
    expect(isAdminRole("staff")).toBe(true);
    expect(isAdminRole("customer")).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
  });
  it("demo admin requires the login cookie", () => {
    expect(hasDemoAdminCookie(null)).toBe(false);
    expect(hasDemoAdminCookie("other=1")).toBe(false);
    expect(hasDemoAdminCookie("demo_admin=1")).toBe(true);
    expect(hasDemoAdminCookie("a=b; demo_admin=1; c=d")).toBe(true);
    expect(hasDemoAdminCookie("demo_admin=0")).toBe(false);
  });
  it("no public-facing admin links in site chrome", () => {
    const chrome = readFileSync("src/components/SiteChrome.tsx", "utf8");
    expect(chrome).not.toContain("/admin");
    expect(chrome).not.toContain("Studio admin");
  });
});

describe("guest lookup manage tokens", () => {
  it("valid token verifies for its booking only", () => {
    const token = issueLookupToken("TBS-ABC123");
    expect(verifyLookupToken(token, "TBS-ABC123")).toBe(true);
    expect(verifyLookupToken(token, "TBS-OTHER1")).toBe(false);
  });
  it("tampered or missing tokens are rejected", () => {
    const token = issueLookupToken("TBS-ABC123");
    expect(verifyLookupToken(token + "x", "TBS-ABC123")).toBe(false);
    expect(verifyLookupToken(null, "TBS-ABC123")).toBe(false);
    expect(verifyLookupToken("garbage", "TBS-ABC123")).toBe(false);
  });
  it("expired tokens are rejected", () => {
    const issued = new Date(Date.now() - 16 * 60_000);
    const token = issueLookupToken("TBS-ABC123", issued);
    expect(verifyLookupToken(token, "TBS-ABC123")).toBe(false);
  });
});
