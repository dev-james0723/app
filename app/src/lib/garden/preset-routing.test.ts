import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { GARDEN_PRESET_PETS, gardenPresetModel } from "./preset-pets";

const { updateSession } = vi.hoisted(() => ({ updateSession: vi.fn() }));
vi.mock("@/lib/supabase/middleware", () => ({ updateSession }));
import { middleware } from "@/middleware";

beforeEach(() => {
  updateSession.mockReset();
  updateSession.mockImplementation(() => NextResponse.redirect("https://example.invalid/en/login"));
});

describe("public companion model routing", () => {
  it("serves each shipped GLB at its original URL without a locale redirect", async () => {
    for (const pet of GARDEN_PRESET_PETS) {
      const response = await middleware(new NextRequest(`https://example.invalid${gardenPresetModel(pet.id)}`));
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("keeps private pet APIs, Garden pages and unknown model paths protected", async () => {
    for (const path of ["/api/garden/pets", "/en/garden", "/en/garden/visit", "/en/garden/pets/private.glb"]) {
      const response = await middleware(new NextRequest(`https://example.invalid${path}`));
      expect(response.headers.get("location")).toBe("https://example.invalid/en/login");
    }
    expect(updateSession).toHaveBeenCalledTimes(4);
    const unknown = await middleware(new NextRequest("https://example.invalid/garden/pets/private.glb"));
    expect(unknown.headers.get("location")).toBe("https://example.invalid/en/garden/pets/private.glb");
    expect(unknown.headers.get("x-middleware-next")).toBeNull();
  });
});
