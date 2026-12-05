import { NextResponse } from "next/server";
import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export const runtime = "nodejs";

const ADMIN_EMAILS = ["ngogrant454@gmail.com", "islam20111975@gmail.com"];

function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON environment variable missing");
  const serviceAccount = JSON.parse(raw);
  serviceAccount.private_key = serviceAccount.private_key?.replace(/\\n/g, "\n");
  return initializeApp({ credential: cert(serviceAccount) });
}

async function verifyAdmin(request) {
  const authorization = request.headers.get("authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken) throw new Error("Login token missing");
  const app = getAdminApp();
  const decoded = await getAuth(app).verifyIdToken(idToken);
  if (!decoded.email || !ADMIN_EMAILS.includes(decoded.email.toLowerCase())) throw new Error("Admin permission required");
  return { app };
}

export async function GET(request) {
  try {
    const { app } = await verifyAdmin(request);
    const auth = getAuth(app);
    const users = [];
    let pageToken;
    let truncated = false;
    do {
      const page = await auth.listUsers(1000, pageToken);
      page.users.forEach(user => {
        if (!user.providerData?.some(provider => provider.providerId === "google.com")) return;
        if (user.email && ADMIN_EMAILS.includes(user.email.toLowerCase())) return;
        users.push({
          uid: user.uid,
          email: user.email || "",
          displayName: user.displayName || "",
          photoURL: user.photoURL || "",
          creationTime: user.metadata?.creationTime || "",
          lastSignInTime: user.metadata?.lastSignInTime || "",
          disabled: !!user.disabled
        });
      });
      pageToken = page.pageToken;
      if (users.length >= 10000 && pageToken) { truncated = true; break; }
    } while (pageToken);
    return NextResponse.json({ users, count: users.length, truncated });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Google Login users load failed" }, { status: 401 });
  }
}
