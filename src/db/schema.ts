import { sql, relations } from 'drizzle-orm';
import {
    pgTable, pgEnum, uuid, varchar, text, timestamp, boolean, integer, date,
    unique, index, primaryKey, check,
} from 'drizzle-orm/pg-core'

// IMPROVEMENT: one shared definition for created_at / updated_at.
// - withTimezone: true → Postgres `timestamptz`. A plain `timestamp` has no zone, so the
//   same value means different moments depending on the server/session time zone.
// - $onUpdate → Drizzle sets updated_at on every UPDATE it runs. `.defaultNow()` alone
//   only fires on INSERT, so updated_at would stay equal to created_at forever.
//   (Note: $onUpdate only covers updates made through Drizzle, not raw SQL.)
const timestamps = {
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
        .defaultNow()
        .notNull()
        .$onUpdate(() => new Date()),
}

// IMPROVEMENT: frequency was a free-text varchar(20), so "dayly" or "" could be stored.
// An enum lets the database reject anything else. Fine for a small, stable set; if
// product ever wants editable values, switch to a lookup table (enum values can be
// added easily but not removed/renamed).
export const frequencyEnum = pgEnum('frequency', ['daily', 'weekly', 'monthly'])

export const users = pgTable('users', {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    username: varchar('username', { length: 255 }).notNull().unique(),
    // IMPROVEMENT: renamed password → password_hash. The column only ever holds the
    // Argon2id hash; the old name invited someone to store/compare the plain password.
    // `text` because the length is decided by the hashing algorithm, not the product.
    passwordHash: text('password_hash').notNull(),
    firstName: varchar('first_name', { length: 50 }),
    lastName: varchar('last_name', { length: 50 }),
    ...timestamps,
})

export const habits = pgTable('habits', {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    description: text('description'),
    frequency: frequencyEnum('frequency').notNull(),
    // IMPROVEMENT: was nullable. A habit with no target makes no sense, and NULL would
    // break progress maths. Now NOT NULL, and the CHECK below rejects 0 / negatives.
    targetCount: integer('target_count').notNull().default(1),
    isActive: boolean('is_active').default(true).notNull(),
    ...timestamps,
}, (table) => [
    // IMPROVEMENT: Postgres does NOT index foreign key columns automatically. Without
    // this, "list my habits" and the cascade when a user is deleted scan the whole table.
    index('habits_user_id_idx').on(table.userId),
    check('habits_target_count_positive', sql`${table.targetCount} > 0`),
])

export const entries = pgTable('entries', {
    id: uuid('id').primaryKey().defaultRandom(),
    habitId: uuid('habit_id').references(() => habits.id, { onDelete: 'cascade' }).notNull(),
    // A calendar day ("2026-12-14"), not a moment in time. Compute it in the USER's
    // time zone in the service, never from the server's UTC clock.
    completionDate: date('completion_date', { mode: 'string' }).notNull(),
    note: text('note'),
    ...timestamps,
}, (table) => [
    // IMPROVEMENT: was a UNIQUE constraint on (habit_id, completion_date), which allowed only
    // one entry per habit per day. That made targetCount > 1 impossible to reach: e.g.
    // "Drink Water", daily, targetCount 8 → the 2nd glass failed with a duplicate-key error.
    // Now each completion is its own row, and a day's progress is
    //   COUNT(entries WHERE habit_id = ? AND completion_date = ?) / habits.target_count.
    // This is a plain (non-unique) index: it keeps that per-day count fast, and because it
    // starts with habit_id it also serves as the index for the habit_id foreign key.
    // Trade-off: the database no longer blocks double-taps; handle that in the app
    // (e.g. an "undo last completion" endpoint).
    index('entries_habit_id_completion_date_idx').on(table.habitId, table.completionDate),
])

export const tags = pgTable('tags', {
    id: uuid('id').primaryKey().defaultRandom(),
    // IMPROVEMENT: tags now belong to a user. Before, there was no owner column, so every
    // user shared one global tag list, and a route had no way to check "is this tag yours?".
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    // IMPROVEMENT: was .unique() globally, so if one user created "health" nobody else
    // could. Uniqueness is now per user — see tags_user_id_name_unique below.
    name: varchar('name', { length: 50 }).notNull(),
    // IMPROVEMENT: added .notNull(). With only a default, a client could still send
    // `color: null` explicitly and store a tag with no colour.
    color: varchar('color', { length: 7 }).notNull().default('#6b7280'),
    ...timestamps,
}, (table) => [
    // Starts with user_id, so it also acts as the index for the user_id foreign key.
    unique('tags_user_id_name_unique').on(table.userId, table.name),
])

export const habitTags = pgTable('habit_tags', {
    // IMPROVEMENT: removed the surrogate `id` column and made (habit_id, tag_id) the
    // primary key. Before, the same tag could be attached to the same habit many times.
    habitId: uuid('habit_id').references(() => habits.id, { onDelete: 'cascade' }).notNull(),
    tagId: uuid('tag_id').references(() => tags.id, { onDelete: 'cascade' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    primaryKey({ columns: [table.habitId, table.tagId] }),
    // IMPROVEMENT: the PK index starts with habit_id, so it can't serve lookups by tag_id
    // ("which habits have this tag?") or the cascade when a tag is deleted. Index it.
    index('habit_tags_tag_id_idx').on(table.tagId),
])

// One row per refresh token. Used by src/auth/refreshTokens.ts.
export const refreshTokens = pgTable('refresh_tokens', {
    id: uuid('id').primaryKey().defaultRandom(),
    // WHY a hash: a stolen copy of this table contains no token that works.
    // `unique` also creates the index used to look a token up.
    tokenHash: text('token_hash').notNull().unique(),
    // WHY cascade: deleting a user also ends their sessions.
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    // One login = one family. Every refresh adds a token to the same family, so we can end
    // the session on one device without touching the others.
    familyId: uuid('family_id').notNull(),
    // Each token works once. WHY keep used rows: a second use is how we notice a stolen token.
    usedAt: timestamp('used_at', { withTimezone: true }),
    revoked: boolean('revoked').notNull().default(false),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
}, (table) => [
    index('refresh_tokens_user_id_idx').on(table.userId),
    index('refresh_tokens_family_id_idx').on(table.familyId),
])

// Relations are NOT database constraints (those are the .references() above). They only
// tell Drizzle's query API (db.query.habits.findMany({ with: { entries: true } })) how
// tables connect, so it can build the JOINs for you.
export const userRelations = relations(users, ({ many }) => ({
    habits: many(habits),
    tags: many(tags), // IMPROVEMENT: added, now that tags have an owner
    refreshTokens: many(refreshTokens),
}))

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
    user: one(users, {
        fields: [refreshTokens.userId],
        references: [users.id],
    }),
}))

export const habitsRelations = relations(habits, ({ one, many }) => ({
    user: one(users, {
        fields: [habits.userId],
        references: [users.id],
    }),
    entries: many(entries),
    // IMPROVEMENT: was `tags: many(tags)`, which is wrong — tags has no habit_id column,
    // so Drizzle can't resolve it. Habits reach tags THROUGH the habit_tags junction table:
    // db.query.habits.findMany({ with: { habitTags: { with: { tag: true } } } })
    habitTags: many(habitTags),
}))

export const entriesRelations = relations(entries, ({ one }) => ({
    habit: one(habits, {
        fields: [entries.habitId],
        references: [habits.id],
    }),
}))

export const tagsRelations = relations(tags, ({ one, many }) => ({
    user: one(users, { // IMPROVEMENT: added, matches the new tags.user_id column
        fields: [tags.userId],
        references: [users.id],
    }),
    habitTags: many(habitTags),
}))

export const habitTagsRelations = relations(habitTags, ({ one }) => ({
    habit: one(habits, {
        fields: [habitTags.habitId],
        references: [habits.id],
    }),
    tag: one(tags, {
        fields: [habitTags.tagId],
        references: [tags.id],
    }),
}))

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Habit = typeof habits.$inferSelect;
export type NewHabit = typeof habits.$inferInsert;
export type Entry = typeof entries.$inferSelect;
export type NewEntry = typeof entries.$inferInsert;
export type Tag = typeof tags.$inferSelect;
export type NewTag = typeof tags.$inferInsert;
export type HabitTag = typeof habitTags.$inferSelect;
export type RefreshToken = typeof refreshTokens.$inferSelect;
export type NewRefreshToken = typeof refreshTokens.$inferInsert;

// IMPROVEMENT: removed the raw createInsertSchema(table) / createSelectSchema(table) exports
// that used to live here. They were unused, and dangerous if picked up later:
// - an insert schema of the whole table lets a client send id, userId, createdAt
//   (mass assignment — e.g. creating a habit for another user);
// - userSelectSchema includes the password hash, so using it to shape a response leaks it.
// Request schemas live in src/validation/schemas.ts and always .pick() an allow-list.
