import { NextRequest, NextResponse } from "next/server";

// Every /api/admin route is for the shop owner only. The database decides who that is
// (function is_admin), the same rule that protects the tables, so signed-in customers
// are refused as well.
//
// Old product links end in the product's id. They are moved here, before the page starts
// loading, so Google receives a real permanent redirect instead of a page that says 200.
export const config = {
  matcher: [
    "/api/admin/:path*",
    "/shop/:category/:subcategory/:id([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})",
  ],
};

async function redirectOldProductLink(req: NextRequest) {
  const [, , , subcategory, id] = req.nextUrl.pathname.split("/");
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/products?id=eq.${id}&select=slug,category,collection,subcategory`,
      { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! }, cache: "no-store" }
    );
    const [product] = res.ok ? await res.json() : [];
    if (product?.slug) {
      const url = req.nextUrl.clone();
      url.pathname = `/shop/${product.category}/${product.collection ?? product.subcategory ?? subcategory}/${product.slug}`;
      return NextResponse.redirect(url, 308);
    }
  } catch (err) {
    console.error("[old product link]", err);
  }
  return NextResponse.next(); // the product page handles anything not found here
}

export async function middleware(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/shop/")) return redirectOldProductLink(req);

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
