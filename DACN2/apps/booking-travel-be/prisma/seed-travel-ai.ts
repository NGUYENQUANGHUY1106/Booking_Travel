import { PrismaClient } from '@prisma/client';
import { todayInVietnam } from '../src/modules/rooms/inventory';

const prisma = new PrismaClient();

async function seed() {
  const dsn = new URL(process.env.DATABASE_URL ?? '');
  if (
    process.env.BOOKING_AI_DEMO !== '1' ||
    process.env.NODE_ENV === 'production' ||
    dsn.hostname !== '127.0.0.1' ||
    dsn.port !== '15449' ||
    dsn.pathname !== '/booking_ai_demo'
  )
    throw new Error(
      'Travel AI fixture is restricted to booking_ai_demo on loopback',
    );
  const out = await prisma.$queryRaw<
    { current_database: string }[]
  >`SELECT current_database()`;
  if (out[0]?.current_database !== 'booking_ai_demo')
    throw new Error('Unexpected database');
  const ownerId = 'seed-user-owner';
  const hotels = [
    {
      slug: 'da-nang-bien',
      city: 'Đà Nẵng',
      name: 'Bờ Biển',
      price: 480000,
      viewCode: 'SEA',
      available: 5,
    },
    {
      slug: 'da-nang-song',
      city: 'Đà Nẵng',
      name: 'Bờ Sông',
      price: 550000,
      available: 4,
    },
    {
      slug: 'da-nang-mot-phong',
      city: 'Đà Nẵng',
      name: 'Một Phòng',
      price: 610000,
      available: 1,
    },
    {
      slug: 'da-nang-het-phong',
      city: 'Đà Nẵng',
      name: 'Hết Phòng',
      price: 520000,
      available: 0,
    },
    {
      slug: 'hoi-an-vuon',
      city: 'Hội An',
      name: 'Vườn Phố',
      price: 480000,
      available: 3,
    },
    {
      slug: 'hue-song-huong',
      city: 'Huế',
      name: 'Sông Hương',
      price: 430000,
      available: 4,
    },
  ];
  for (const fixture of hotels) {
    const id = `ai-demo-${fixture.slug}`;
    await prisma.hotel.upsert({
      where: { id },
      update: {},
      create: {
        id,
        slug: id,
        ownerId,
        city: fixture.city,
        province: fixture.city,
        name: `Demo AI · ${fixture.name}`,
        description: 'Khách sạn giả trong cơ sở dữ liệu kiểm thử.',
        status: 'APPROVED',
        isVisible: true,
        starRating: 3,
      },
    });
    for (const [suffix, amount, capacity] of [
      ['double', fixture.price, 2],
      ['family', fixture.price + 200000, 4],
    ] as const) {
      if (suffix === 'family' && fixture.available <= 1) continue;
      const roomId = `${id}-${suffix}`;
      await prisma.room.upsert({
        where: { id: roomId },
        update: {},
        create: {
          id: roomId,
          hotelId: id,
          name: suffix === 'double' ? 'Phòng đôi demo' : 'Phòng gia đình demo',
          type: suffix === 'double' ? 'DOUBLE' : 'FAMILY',
          bedInfo: 'Giường đôi',
          viewCode: fixture.viewCode,
          basePrice: amount,
          quantity: fixture.available,
          capacityAdults: capacity,
          capacityChildren: 1,
        },
      });
    }
  }
  console.log(
    `Travel AI seeded ${hotels.length} fictional hotels · ${todayInVietnam()}`,
  );
}

void seed()
  .finally(() => prisma.$disconnect())
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : 'Travel AI seed error',
    );
    process.exitCode = 1;
  });
