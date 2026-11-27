"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/schema";
import { requireAuth } from "@/lib/session";

export async function deleteAccountAction() {
  const session = await requireAuth();
  await db.delete(user).where(eq(user.id, session.user.id));
  redirect("/");
}
