import { pgTable, uuid, varchar, text, timestamp, boolean, integer, date, unique} from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm';
import {createInsertSchema, createSelectSchema} from 'drizzle-zod';


export const users = pgTable('users', {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 255}).notNull().unique(),
    username: varchar('username', { length: 255}).notNull().unique(),
    password: varchar('password', { length: 255}).notNull(),
    firstName: varchar('first_name', { length: 50}),
    lastName: varchar('last_name', {length: 50}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull()
})

export const habits = pgTable('habits', {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, {onDelete: 'cascade'}).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    description: text('description'),
    frequency: varchar('frequency', { length: 20}).notNull(),
    targetCount: integer('target_count').default(1),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull()
})

export const entries = pgTable('entries', {
    id: uuid('id').primaryKey().defaultRandom(),
    habitId: uuid('habit_id').references(() => habits.id, {onDelete: 'cascade'}).notNull(),
    // A calendar day ("2026-12-14"), not a moment in time. Compute it in the USER's
    // time zone in the service, never from the server's UTC clock.
    completionDate: date('completion_date', { mode: 'string' }).notNull(),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull()
}, (table) => [
    // A habit can be completed at most once per day. The service should also check,
    // but only this constraint stops two requests at the same moment from both inserting.
    unique('entries_habit_id_completion_date_unique').on(table.habitId, table.completionDate),
])

export const tags = pgTable('tags', {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', {length: 50}).notNull().unique(), //Please make sure the name is unique (per user, not globally) and not null
    color: varchar('color', {length: 7}).default('#6b7280'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull()
})

export const habitTags = pgTable('habit_tags', {
    id: uuid('id').primaryKey().defaultRandom(),
    habitId: uuid('habit_id').references(() => habits.id, {onDelete: 'cascade'}).notNull(),
    tagId: uuid('tag_id').references(() => tags.id, {onDelete: 'cascade'}).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
})


// What does this mean exactly?
export const userRelations = relations(users, ({many}) => ({
    habits: many(habits),
}))

export const habitsRelations = relations(habits, ({one, many}) => ({
    user: one(users, {
        fields: [habits.userId],
        references: [users.id],
    }),
    entries: many(entries),
    tags: many(tags),
}))

export const entriesRelations = relations(entries, ({one}) => ({
    habit: one(habits, {
        fields: [entries.habitId],
        references: [habits.id],
    }),
}))

export const tagsRelations = relations(tags, ({many}) => ({
    habitTags: many(habitTags),
}))

export const habitTagsRelations = relations(habitTags, ({one}) => ({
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
export type Habit = typeof habits.$inferSelect;
export type Entry = typeof entries.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type HabitTag = typeof habitTags.$inferSelect;

export const userInsertSchema = createInsertSchema(users);
export const habitInsertSchema = createInsertSchema(habits);
export const entryInsertSchema = createInsertSchema(entries);
export const tagInsertSchema = createInsertSchema(tags);
export const habitTagInsertSchema = createInsertSchema(habitTags);

export const userSelectSchema = createSelectSchema(users);
export const habitSelectSchema = createSelectSchema(habits);
export const entrySelectSchema = createSelectSchema(entries);
export const tagSelectSchema = createSelectSchema(tags);
export const habitTagSelectSchema = createSelectSchema(habitTags);