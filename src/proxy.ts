import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale } from "@/lib/i18n";

// Sends paths without a language prefix to the visitor's preferred language.
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (hasLocale(url.pathname.split("/")[1])) return;

  const preferred = (request.headers.get("accept-language") ?? "")
    .split(",")
    .map((part) => part.trim().slice(0, 2).toLowerCase())
    .find(hasLocale);

  url.pathname = `/${preferred ?? defaultLocale}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next|api|.*\\..*).*)"] };
