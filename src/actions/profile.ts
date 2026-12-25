"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUserId } from "@/lib/require-user";
import { profileSchema, type ProfileInput } from "@/lib/zod-schemas";

export async function updateProfile(input: ProfileInput) {
  const userId = await requireUserId();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }

  await db
    .update(users)
    .set({ name: parsed.data.name })
    .where(eq(users.id, userId));

  // nama tampil di menu akun, yang dipasang di layout
  revalidatePath("/", "layout");
  return { success: true };
}
