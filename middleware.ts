import { NextRequest, NextResponse } from "next/server";

// Every /api/admin route is for the shop owner only. The database decides who that is
// (function is_admin), the same rule that protects the tables, so signed-in customers
// are refused as well.
export const config = { matcher: "/api/admin/:path*" };

export async function middleware(req: NextRequest) {
  const authorization = req.headers.get("authorization") ?? "";
  if (authorization.startsWith("Bearer ")) {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/is_admin`, {
        method: "POST",
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          Authorization: authorization,
          "Content-Type": "application/json",
        },
        body: "{}",
        cache: "no-store",
      });
      if (res.ok && (await res.json()) === true) return NextResponse.next();
    } catch (err) {
      console.error("[admin middleware]", err);
      return NextResponse.json({ error: "Could not check your login. Please try again." }, { status: 503 });
    }
  }
  return NextResponse.json({ error: "Please sign in with the admin login." }, { status: 401 });
}
