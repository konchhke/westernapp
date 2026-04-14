import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import type { AppRole } from "@/lib/auth-roles";
import { resolveAuthSecret } from "@/lib/auth-secret";

type UserRow = { password: string; role: AppRole };

function parseUsers(): Record<string, UserRow> {
  const raw = process.env.AUTH_USERS_JSON;
  if (!raw) {
    return {
      "admin@school.local": { password: "admin123", role: "admin" },
      "teacher@school.local": { password: "teacher123", role: "teacher" },
      "mentor@school.local": { password: "mentor123", role: "class_mentor" },
    };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, { password: string; role: string }>;
    const out: Record<string, UserRow> = {};
    for (const [email, row] of Object.entries(parsed)) {
      const role = row.role as AppRole;
      if (row.password && (role === "admin" || role === "teacher" || role === "class_mentor")) {
        out[email.toLowerCase().trim()] = { password: row.password, role };
      }
    }
    if (Object.keys(out).length > 0) return out;
  } catch {
    /* fall through */
  }
  return {
    "admin@school.local": { password: "admin123", role: "admin" },
    "teacher@school.local": { password: "teacher123", role: "teacher" },
    "mentor@school.local": { password: "mentor123", role: "class_mentor" },
  };
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "you@school.edu" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.toLowerCase().trim();
        const password = credentials?.password ?? "";
        if (!email || !password) return null;

        const users = parseUsers();
        const row = users[email];
        if (!row || row.password !== password) return null;

        return {
          id: email,
          email,
          name: email.split("@")[0],
          role: row.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as AppRole;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  secret: resolveAuthSecret(),
};
