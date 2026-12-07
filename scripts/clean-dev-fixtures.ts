import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

/**
 * Removes records that automated test runs create in a local dev database.
 * It never creates hotels or content: the only real properties come from prisma/seed.ts.
 */
const prisma = new PrismaClient();

async function main() {
  const testHotels = await prisma.hotel.findMany({
    where: { OR: [{ slug: { startsWith: 'terraa-jaipur-bagh-' } }, { slug: { startsWith: 'test-fixture-' } }] },
    select: { id: true, slug: true },
  });
  for (const h of testHotels) {
    const bookings = await prisma.booking.findMany({ where: { hotelId: h.id }, select: { id: true } });
    await prisma.payment.deleteMany({ where: { bookingId: { in: bookings.map((b) => b.id) } } });
    await prisma.booking.deleteMany({ where: { hotelId: h.id } });
    await prisma.room.deleteMany({ where: { hotelId: h.id } });
    await prisma.hotelImage.deleteMany({ where: { hotelId: h.id } });
    await prisma.hotel.delete({ where: { id: h.id } }).catch(() =>
      prisma.hotel.update({ where: { id: h.id }, data: { status: 'ARCHIVED' } })
    );
  }

  const testLeads = await prisma.lead.findMany({
    // example.test / example.com are reserved domains: only tests and old sample data use them.
    where: { OR: [{ email: { endsWith: '@example.test' } }, { email: { endsWith: '@example.com' } }] },
    select: { id: true },
  });
  for (const l of testLeads) {
    await prisma.leadActivity.deleteMany({ where: { leadId: l.id } });
    await prisma.notification.deleteMany({ where: { leadId: l.id } });
    await prisma.lead.delete({ where: { id: l.id } }).catch(() => undefined);
  }

  console.log(`Removed ${testHotels.length} test hotels and ${testLeads.length} test booking requests.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
