import { NextResponse, type NextRequest } from "next/server";
import { isGardenGeneratedModelPath } from "@/lib/garden/generated-assets";
import { GARDEN_PRESET_PETS, gardenPresetModel } from "@/lib/garden/preset-pets";
import { applyLocalePrefixRedirect } from "@/lib/i18n/locale-middleware";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  // Auth middleware should not intercept public Garden model files.
  if (
    isGardenGeneratedModelPath(request.nextUrl.pathname) ||
    GARDEN_PRESET_PETS.some(
      (pet) => request.nextUrl.pathname === gardenPresetModel(pet.id),
    )
  ) {
    return NextResponse.next();
  }
  const localeRedirect = applyLocalePrefixRedirect(request);
  if (localeRedirect) return localeRedirect;
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|json|lottie|webmanifest)$).*)",
  ],
};
