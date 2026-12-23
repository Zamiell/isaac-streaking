import { getAuth } from "@/lib/auth";

async function handler(request: Request): Promise<Response> {
  const auth = getAuth();
  return auth === undefined
    ? new Response("Signing in is not configured.", { status: 503 })
    : await auth.handler(request);
}

export { handler as GET, handler as POST };
