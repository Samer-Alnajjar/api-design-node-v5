import { pathToFileURL } from 'node:url'
import { db, pool } from './connection.ts'
import { users, habits, entries, tags, habitTags } from './schema.ts'
import { hashPassword } from '../auth/passwords.ts'
import { env } from '../../env.ts'

const LOCAL_HOSTS = ['localhost', '127.0.0.1']

function assertSafeToWipe() {
  const { hostname } = new URL(env.DATABASE_URL)
  if (env.NODE_ENV === 'production' || !LOCAL_HOSTS.includes(hostname)) {
    throw new Error(`Refusing to seed: "${hostname}" is not a local database`)
  }
}

export async function seed() {
  assertSafeToWipe()

  // Hashed like a real sign-up, so login can verify it. It skips the 15-character rule on
  // purpose: this is a local demo account only.
  const passwordHash = await hashPassword('demo123')

  await db.transaction(async (tx) => {
    await tx.delete(entries)
    await tx.delete(habitTags)
    await tx.delete(habits)
    await tx.delete(tags)
    await tx.delete(users)

    const [demoUser] = await tx.insert(users).values({
      email: 'demo@app.com', username: 'demo', passwordHash,
      firstName: 'Demo', lastName: 'Person',
    }).returning()

    const [healthTag] = await tx.insert(tags)
      .values({ userId: demoUser.id, name: 'Health', color: '#10B981' }).returning()

    const [exercise] = await tx.insert(habits).values({
      userId: demoUser.id, name: 'Exercise', frequency: 'daily', targetCount: 1,
    }).returning()

    await tx.insert(habitTags).values({ habitId: exercise.id, tagId: healthTag.id })

    // completionDate is a calendar day ('YYYY-MM-DD'), built from the local date parts.
    // Not toISOString(): that's UTC and can land on the wrong day near midnight.
    const toDay = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

    const today = new Date()

    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(today.getDate() - i)
      return { habitId: exercise.id, completionDate: toDay(d), note: i === 0 ? 'Great workout!' : null }
    })
    await tx.insert(entries).values(week)
  })

  console.log('Seeded. Login: demo@app.com / demo123')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await seed()
  } catch (err) {
    console.error('Seed failed:', err)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}