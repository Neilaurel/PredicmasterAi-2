import { db, isSqlConfigured } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string) {
  if (!isSqlConfigured || !db) {
    return {
      uid,
      email,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }

  try {
    const result = await db.insert(users)
      .values({
        uid,
        email,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    // Cloud SQL is secondary/optional since Firestore is the primary database
    return {
      uid,
      email,
      createdAt: new Date(),
      updatedAt: new Date()
    };
  }
}
