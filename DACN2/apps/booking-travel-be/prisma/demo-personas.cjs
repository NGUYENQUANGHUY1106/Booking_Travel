/* Isolated, repeatable presentation data. Never point this script at the normal app database. */
const { PrismaClient } = require('@prisma/client');
const { hash, compare } = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const VERSION = 2;
const PREFIX = 'demo-personas-v1';
const prisma = new PrismaClient();
const ROOT = path.resolve(__dirname, '../../..');
const SECRET_FILE = path.join(ROOT, '.env.demo.personas');
const MANIFEST_FILE = path.join(
  ROOT,
  '.local-media',
  'demo-personas-manifest.json',
);
const MEDIA_DIR = path.join(ROOT, '.local-media', 'demo-personas');
const ASSET_DIR = path.join(
  ROOT,
  'apps/booking-travel-app/src/features/traveler/assets',
);
const ids = (kind, name) => `${PREFIX}-${kind}-${name}`;
const date = (value) => new Date(`${value}T00:00:00.000Z`);
const day = (base, offset) => new Date(base.getTime() + offset * 86400000);
const iso = (value) => value.toISOString().slice(0, 10);
const money = (value) => String(value);
const A = ids('user', 'mai-chi-phuoc');
const B = ids('user', 'nguyen-quang-huy');
const OWNER = ids('user', 'tran-minh-quan');
const ADMIN = ids('user', 'admin');
const PERSONAS = {
  A: { email: 'mai.chi.phuoc.demo@example.com', name: 'Mai Chí Phước' },
  B: { email: 'nguyen.quang.huy.demo@example.com', name: 'Nguyễn Quang Huy' },
  OWNER: { email: 'tran.minh.quan.demo@example.com', name: 'Trần Minh Quân' },
};
const HOTELS = [
  {
    key: 'danang',
    name: '[DEMO] Biển Xanh Đà Nẵng',
    slug: 'demo-personas-bien-xanh-da-nang',
    city: 'Đà Nẵng',
    province: 'Đà Nẵng',
    address: '24 Võ Nguyên Giáp',
    lat: 16.0678,
    lng: 108.2452,
    type: 'HOTEL',
    amenities: ['WIFI', 'BREAKFAST', 'POOL'],
    asset: 'a83c5.png',
    base: 900000,
  },
  {
    key: 'hoian',
    name: '[DEMO] Vườn Hội An',
    slug: 'demo-personas-vuon-hoi-an',
    city: 'Hội An',
    province: 'Quảng Nam',
    address: '18 Trần Phú',
    lat: 15.8776,
    lng: 108.3262,
    type: 'HOMESTAY',
    amenities: ['WIFI', 'PARKING'],
    asset: '9d43f.png',
    base: 620000,
  },
  {
    key: 'hue',
    name: '[DEMO] Sông Hương Huế',
    slug: 'demo-personas-song-huong-hue',
    city: 'Huế',
    province: 'Thừa Thiên Huế',
    address: '35 Lê Lợi',
    lat: 16.4651,
    lng: 107.5893,
    type: 'HOTEL',
    amenities: ['WIFI', 'BREAKFAST', 'PARKING'],
    asset: 'a6086.png',
    base: 750000,
  },
  {
    key: 'pending',
    name: '[DEMO] Nhà Vườn Chờ Duyệt',
    slug: 'demo-personas-nha-vuon-cho-duyet',
    city: 'Đà Nẵng',
    province: 'Đà Nẵng',
    address: '12 Nguyễn Văn Thoại',
    lat: 16.0568,
    lng: 108.2411,
    type: 'VILLA',
    amenities: ['WIFI'],
    asset: 'b561a.png',
    base: 1100000,
  },
];

function guard() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const url = new URL(process.env.DATABASE_URL);
  const db = decodeURIComponent(url.pathname.slice(1));
  const host = url.hostname.toLowerCase();
  if (
    !['localhost', '127.0.0.1', '::1'].includes(host) ||
    db !== 'booking_travel_demo_personas' ||
    !['development', 'test'].includes(process.env.NODE_ENV || 'development')
  ) {
    throw new Error(
      `Refusing non-isolated database: host=${host}, database=${db}, NODE_ENV=${process.env.NODE_ENV || 'development'}`,
    );
  }
  console.log(
    `Demo target: host=${host}, database=${db}, namespace=${PREFIX}, version=${VERSION}`,
  );
}

function asOfDate() {
  const input =
    process.env.DEMO_AS_OF_DATE ||
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || iso(date(input)) !== input)
    throw new Error('DEMO_AS_OF_DATE must be YYYY-MM-DD');
  return date(input);
}

function credentials(write) {
  if (fs.existsSync(SECRET_FILE)) {
    const values = Object.fromEntries(
      fs
        .readFileSync(SECRET_FILE, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const p = line.indexOf('=');
          return [line.slice(0, p), line.slice(p + 1)];
        }),
    );
    if (
      [
        'DEMO_USER_A_PASSWORD',
        'DEMO_USER_B_PASSWORD',
        'DEMO_OWNER_PASSWORD',
        'DEMO_ADMIN_PASSWORD',
      ].every((key) => values[key])
    )
      return values;
    throw new Error(
      'Incomplete local demo credentials file; refusing to rotate passwords silently',
    );
  }
  if (!write) return null;
  const values = Object.fromEntries(
    [
      'DEMO_USER_A_PASSWORD',
      'DEMO_USER_B_PASSWORD',
      'DEMO_OWNER_PASSWORD',
      'DEMO_ADMIN_PASSWORD',
    ].map((key) => [key, randomBytes(27).toString('base64url')]),
  );
  fs.writeFileSync(
    SECRET_FILE,
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n') + '\n',
    { mode: 0o600, flag: 'wx' },
  );
  return values;
}

async function safeUpsert(model, id, data) {
  const existing = await model.findUnique({
    where: { id },
    select: { id: true },
  });
  return model.upsert({ where: { id }, create: { id, ...data }, update: data });
}

async function migrateLegacyUserIds() {
  const legacyUsers = [
    [ids('user', 'a'), A, 'demo.user.a@example.com', 'USER'],
    [ids('user', 'b'), B, 'demo.user.b@example.com', 'USER'],
    [ids('user', 'owner'), OWNER, 'demo.owner.a@example.com', 'HOTEL_OWNER'],
  ];
  await prisma.$transaction(async (tx) => {
    for (const [oldId, newId, oldEmail, role] of legacyUsers) {
      const oldUser = await tx.user.findUnique({ where: { id: oldId } });
      if (!oldUser) continue;
      if (oldUser.email !== oldEmail || oldUser.role !== role)
        throw new Error(`Unexpected legacy demo account: ${oldId}`);
      if (await tx.user.findUnique({ where: { id: newId } }))
        throw new Error(`Both legacy and new demo accounts exist: ${oldId}`);
      await tx.user.update({ where: { id: oldId }, data: { id: newId } });
    }
  });
}

async function seed() {
  const asOf = asOfDate();
  const pw = credentials(true);
  await migrateLegacyUserIds();
  const users = [
    [
      A,
      PERSONAS.A.email,
      PERSONAS.A.name,
      'USER',
      pw.DEMO_USER_A_PASSWORD,
      '0900000101',
    ],
    [
      B,
      PERSONAS.B.email,
      PERSONAS.B.name,
      'USER',
      pw.DEMO_USER_B_PASSWORD,
      '0900000102',
    ],
    [
      OWNER,
      PERSONAS.OWNER.email,
      PERSONAS.OWNER.name,
      'HOTEL_OWNER',
      pw.DEMO_OWNER_PASSWORD,
      '0900000103',
    ],
    [
      ADMIN,
      'demo.admin@example.com',
      'Demo Quản trị hỗ trợ',
      'ADMIN',
      pw.DEMO_ADMIN_PASSWORD,
      '0900000104',
    ],
  ];
  const hashes = await Promise.all(
    users.map(async ([id, email, , , password]) => {
      const existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true, passwordHash: true },
      });
      if (existing && existing.id !== id)
        throw new Error(`Demo email collision: ${email}`);
      return existing && (await compare(password, existing.passwordHash))
        ? existing.passwordHash
        : hash(password, 12);
    }),
  );
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  for (const hotel of HOTELS) {
    const target = path.join(MEDIA_DIR, `demopersona${hotel.key}cover`);
    fs.copyFileSync(path.join(ASSET_DIR, hotel.asset), target);
    for (let index = 0; index < 2; index++) {
      const roomTarget = path.join(
        MEDIA_DIR,
        `demopersona${hotel.key}room${index + 1}`,
      );
      fs.copyFileSync(path.join(ASSET_DIR, hotel.asset), roomTarget);
    }
  }

  await prisma.$transaction(
    async (tx) => {
      for (const [
        index,
        [id, email, fullName, role, , phone],
      ] of users.entries()) {
        await safeUpsert(tx.user, id, {
          email,
          fullName,
          phone,
          role,
          passwordHash: hashes[index],
          status: 'ACTIVE',
          isActive: true,
          emailVerifiedAt: asOf,
          termsAcceptedAt: asOf,
          nationality: 'Việt Nam',
          address: 'Dữ liệu demo, Việt Nam',
          displayLanguage: 'vi',
          displayCurrency: 'VND',
        });
      }
      await safeUpsert(tx.adminProfile, ids('profile', 'admin'), {
        userId: ADMIN,
        title: 'Quản trị demo',
        permissions: [
          'HOTEL_REVIEW',
          'USER_MANAGEMENT',
          'BOOKING_SUPPORT',
          'PROMOTION_MANAGEMENT',
        ],
      });
      await safeUpsert(tx.hotelOwnerApplication, ids('application', 'owner'), {
        userId: OWNER,
        status: 'VERIFIED',
        version: 1,
        revision: 1,
        businessName: '[DEMO] Cụm chỗ ở miền Trung',
        businessAddress: '24 Võ Nguyên Giáp, Đà Nẵng',
        representativeName: PERSONAS.OWNER.name,
        businessPhone: '0900000103',
        accommodationType: 'HOTEL',
        submittedAt: day(asOf, -60),
        reviewedAt: day(asOf, -58),
        reviewedById: ADMIN,
        approvalNote: 'Fixture demo trong database cô lập',
        reviewHistory: [],
      });
      await safeUpsert(tx.hotelOwnerProfile, ids('profile', 'owner'), {
        userId: OWNER,
        isActive: true,
        verifiedAt: day(asOf, -58),
      });
      await safeUpsert(
        tx.ownerApplicationAudit,
        ids('audit', 'owner-approved'),
        {
          applicationId: ids('application', 'owner'),
          applicantId: OWNER,
          actorId: ADMIN,
          action: 'APPROVE',
          oldStatus: 'PENDING',
          newStatus: 'VERIFIED',
          version: 1,
          reason: 'Fixture demo trong database cô lập',
          createdAt: day(asOf, -58),
        },
      );
      await safeUpsert(tx.userPreference, ids('preference', 'a'), {
        userId: A,
        budgetMin: 600000,
        budgetMax: 1600000,
        accommodationTypes: ['HOTEL', 'RESORT'],
        tripTypes: ['COUPLE'],
        preferredAmenities: ['WIFI', 'BREAKFAST'],
        preferredAreas: ['BEACHFRONT'],
      });
      await safeUpsert(tx.userPreference, ids('preference', 'b'), {
        userId: B,
        budgetMin: 400000,
        budgetMax: 1100000,
        accommodationTypes: ['HOMESTAY', 'HOTEL'],
        tripTypes: ['FAMILY'],
        preferredAmenities: ['WIFI', 'PARKING'],
        preferredAreas: ['LOCAL_CULTURE'],
      });
      for (const hotel of HOTELS) {
        const hotelId = ids('hotel', hotel.key);
        const pending = hotel.key === 'pending';
        const mediaId = `demopersona${hotel.key}cover`;
        await safeUpsert(tx.hotel, hotelId, {
          ownerId: OWNER,
          name: hotel.name,
          slug: hotel.slug,
          description: `${hotel.name}: dữ liệu trình bày, không nhận đặt phòng thật.`,
          addressLine: hotel.address,
          city: hotel.city,
          province: hotel.province,
          latitude: hotel.lat,
          longitude: hotel.lng,
          accommodationType: hotel.type,
          contactEmail: PERSONAS.OWNER.email,
          contactPhone: '0900000103',
          checkInTime: '14:00',
          checkOutTime: '12:00',
          status: pending ? 'PENDING' : 'APPROVED',
          isVisible: !pending,
          amenities: hotel.amenities,
          coverImageUrl: null,
        });
        await tx.hotelPolicy.upsert({
          where: { hotelId },
          create: {
            hotelId,
            cancellationPolicy: 'Hủy trước giờ nhận phòng 48 giờ: hoàn 100%.',
            refundRules: [
              { minimumHoursBeforeCheckIn: 48, refundPercent: 100 },
              { minimumHoursBeforeCheckIn: 0, refundPercent: 0 },
            ],
            houseRules: 'Không hút thuốc trong phòng.',
          },
          update: {
            cancellationPolicy: 'Hủy trước giờ nhận phòng 48 giờ: hoàn 100%.',
            refundRules: [
              { minimumHoursBeforeCheckIn: 48, refundPercent: 100 },
              { minimumHoursBeforeCheckIn: 0, refundPercent: 0 },
            ],
          },
        });
        await safeUpsert(tx.hotelSubmission, ids('submission', hotel.key), {
          hotelId,
          ownerId: OWNER,
          version: 1,
          snapshot: { name: hotel.name, address: hotel.address, fixture: true },
          status: pending ? 'PENDING' : 'APPROVED',
          submittedAt: day(asOf, pending ? -1 : -45),
          decidedById: pending ? null : ADMIN,
          decidedAt: pending ? null : day(asOf, -44),
        });
        await safeUpsert(
          tx.hotelSubmissionAudit,
          ids('audit', `hotel-${hotel.key}`),
          {
            submissionId: ids('submission', hotel.key),
            actorId: pending ? OWNER : ADMIN,
            action: pending ? 'SUBMIT' : 'APPROVE',
            oldStatus: pending ? 'DRAFT' : 'PENDING',
            newStatus: pending ? 'PENDING' : 'APPROVED',
            hotelId,
            version: 1,
            createdAt: day(asOf, pending ? -1 : -44),
            requestId: ids('request', hotel.key),
          },
        );
        const size = fs.statSync(path.join(MEDIA_DIR, mediaId)).size;
        await safeUpsert(tx.hotelMedia, mediaId, {
          hotelId,
          roomId: null,
          ownerId: OWNER,
          objectKey: `demo-personas/${hotel.key}/cover.png`,
          mimeType: 'image/png',
          expectedSize: size,
          status: 'READY',
          sortOrder: 0,
          isCover: true,
          verifiedAt: day(asOf, -44),
          deletedAt: null,
        });
        for (let index = 0; index < 2; index++) {
          const roomId = ids('room', `${hotel.key}-${index + 1}`);
          await safeUpsert(tx.room, roomId, {
            hotelId,
            name: index ? 'Phòng gia đình' : 'Phòng tiêu chuẩn',
            type: index ? 'FAMILY' : 'STANDARD',
            description: 'Hạng phòng demo',
            bedInfo: index ? '2 giường đôi' : '1 giường đôi',
            capacityAdults: index ? 4 : 2,
            capacityChildren: index ? 2 : 1,
            quantity: 2,
            basePrice: money(hotel.base + index * 250000),
            status: 'ACTIVE',
            amenities: hotel.amenities,
          });
          const roomMediaId = `demopersona${hotel.key}room${index + 1}`;
          await safeUpsert(tx.hotelMedia, roomMediaId, {
            hotelId,
            roomId,
            ownerId: OWNER,
            objectKey: `demo-personas/${hotel.key}/room-${index + 1}.png`,
            mimeType: 'image/png',
            expectedSize: fs.statSync(path.join(MEDIA_DIR, roomMediaId)).size,
            status: 'READY',
            sortOrder: 0,
            isCover: true,
            verifiedAt: day(asOf, -44),
            deletedAt: null,
          });
          await safeUpsert(
            tx.roomPricingRule,
            ids('price', `${hotel.key}-${index + 1}`),
            {
              roomId,
              kind: 'SEASON',
              label: 'Mùa cao điểm demo',
              startDate: day(asOf, 14),
              endDateExclusive: day(asOf, 21),
              price: money(hotel.base + index * 250000 + 100000),
              active: true,
              createdById: OWNER,
              updatedById: OWNER,
            },
          );
        }
      }
      const h0 = ids('hotel', 'danang');
      const h1 = ids('hotel', 'hoian');
      const r0 = ids('room', 'danang-1');
      const r1 = ids('room', 'hoian-1');
      await safeUpsert(tx.roomInventoryBlock, ids('block', 'danang'), {
        roomId: r0,
        hotelId: h0,
        actorId: OWNER,
        startDate: day(asOf, 20),
        endDateExclusive: day(asOf, 21),
        quantity: 2,
        reason: 'Bảo trì demo',
        active: true,
        idempotencyKey: ids('block-key', 'danang'),
      });
      await safeUpsert(tx.ownerPromotion, ids('promotion', 'danang'), {
        code: 'DEMO-OWNER-10',
        hotelId: h0,
        title: 'Ưu đãi demo 10%',
        description: 'Chỉ dùng trong môi trường demo',
        status: 'ACTIVE',
        discountType: 'PERCENT',
        discountValue: '10',
        maxDiscount: '200000',
        startsAt: day(asOf, -1),
        endsAt: day(asOf, 30),
        stayStart: asOf,
        stayEnd: day(asOf, 45),
        roomIds: [],
        minNights: 1,
        quota: 50,
        createdById: OWNER,
      });
      const bookings = [
        {
          key: 'a-completed',
          user: A,
          hotel: HOTELS[0],
          roomId: r0,
          start: -10,
          end: -8,
          status: 'COMPLETED',
          amount: 1800000,
          method: 'PAY_AT_HOTEL',
        },
        {
          key: 'a-future',
          user: A,
          hotel: HOTELS[2],
          roomId: ids('room', 'hue-1'),
          start: 12,
          end: 14,
          status: 'CONFIRMED',
          amount: 1500000,
          method: 'PAY_AT_HOTEL',
        },
        {
          key: 'b-future',
          user: B,
          hotel: HOTELS[1],
          roomId: r1,
          start: 8,
          end: 10,
          status: 'CONFIRMED',
          amount: 1240000,
          method: 'PAY_AT_HOTEL',
        },
        {
          key: 'b-cancelled',
          user: B,
          hotel: HOTELS[0],
          roomId: r0,
          start: 25,
          end: 27,
          status: 'CANCELLED',
          amount: 1800000,
          method: 'PAY_AT_HOTEL',
        },
      ];
      for (const b of bookings) {
        const bookingId = ids('booking', b.key);
        const hotelId = ids('hotel', b.hotel.key);
        await safeUpsert(tx.booking, bookingId, {
          code: `DEMO-${b.key.toUpperCase()}`,
          userId: b.user,
          hotelId,
          roomId: b.roomId,
          hotelNameSnapshot: b.hotel.name,
          hotelAddressSnapshot: `${b.hotel.address}, ${b.hotel.city}`,
          roomNameSnapshot: 'Phòng tiêu chuẩn',
          roomTypeSnapshot: 'STANDARD',
          checkIn: day(asOf, b.start),
          checkOut: day(asOf, b.end),
          adults: 2,
          children: 0,
          roomCount: 1,
          nights: 2,
          pricePerNight: money(b.amount / 2),
          totalAmount: money(b.amount),
          nightlyRatesSnapshot: [0, 1].map((i) => ({
            date: iso(day(asOf, b.start + i)),
            price: String(b.amount / 2),
            source: 'BASE',
            ruleId: null,
          })),
          cancellationPolicySnapshot:
            'Hủy trước giờ nhận phòng 48 giờ: hoàn 100%.',
          refundRulesSnapshot: [
            { minimumHoursBeforeCheckIn: 48, refundPercent: 100 },
            { minimumHoursBeforeCheckIn: 0, refundPercent: 0 },
          ],
          checkInTimeSnapshot: '14:00',
          checkOutTimeSnapshot: '12:00',
          status: b.status,
          paymentMethod: b.method,
          guestName: b.user === A ? PERSONAS.A.name : PERSONAS.B.name,
          guestEmail: b.user === A ? PERSONAS.A.email : PERSONAS.B.email,
          guestPhone: b.user === A ? '0900000101' : '0900000102',
          createdAt: day(asOf, b.start < 0 ? b.start - 8 : -3),
          cancelledAt: b.status === 'CANCELLED' ? day(asOf, -1) : null,
          cancellationReason:
            b.status === 'CANCELLED' ? 'Thay đổi kế hoạch demo' : null,
          actualCheckInAt: b.status === 'COMPLETED' ? day(asOf, -10) : null,
          actualCheckOutAt: b.status === 'COMPLETED' ? day(asOf, -8) : null,
          completedAt: b.status === 'COMPLETED' ? day(asOf, -8) : null,
          checkedInById: b.status === 'COMPLETED' ? OWNER : null,
          checkedOutById: b.status === 'COMPLETED' ? OWNER : null,
        });
        await safeUpsert(tx.payment, ids('payment', b.key), {
          reference: `DEMO-PAY-${b.key.toUpperCase()}`,
          bookingId,
          userId: b.user,
          provider: 'DEMO_FIXTURE',
          amount: money(b.amount),
          currency: 'VND',
          method: 'PAY_AT_HOTEL',
          status:
            b.status === 'COMPLETED'
              ? 'SUCCESS'
              : b.status === 'CANCELLED'
                ? 'CANCELLED'
                : 'PENDING',
          idempotencyKey: ids('payment-key', b.key),
          collectedById: b.status === 'COMPLETED' ? OWNER : null,
          propertyCollectionMethod: b.status === 'COMPLETED' ? 'CASH' : null,
          paidAt: b.status === 'COMPLETED' ? day(asOf, -10) : null,
          succeededAt: b.status === 'COMPLETED' ? day(asOf, -10) : null,
        });
      }
      const refundedId = ids('booking', 'b-refunded');
      const refundedPaymentId = ids('payment', 'b-refunded');
      await safeUpsert(tx.booking, refundedId, {
        code: 'DEMO-B-REFUNDED',
        userId: B,
        hotelId: h0,
        roomId: r0,
        hotelNameSnapshot: HOTELS[0].name,
        hotelAddressSnapshot: `${HOTELS[0].address}, ${HOTELS[0].city}`,
        roomNameSnapshot: 'Phòng tiêu chuẩn',
        roomTypeSnapshot: 'STANDARD',
        checkIn: day(asOf, 35),
        checkOut: day(asOf, 37),
        adults: 2,
        children: 0,
        roomCount: 1,
        nights: 2,
        pricePerNight: '900000',
        totalAmount: '1800000',
        nightlyRatesSnapshot: [0, 1].map((i) => ({
          date: iso(day(asOf, 35 + i)),
          price: '900000',
          source: 'BASE',
          ruleId: null,
        })),
        cancellationPolicySnapshot:
          'Hủy trước giờ nhận phòng 48 giờ: hoàn 100%.',
        refundRulesSnapshot: [
          { minimumHoursBeforeCheckIn: 48, refundPercent: 100 },
          { minimumHoursBeforeCheckIn: 0, refundPercent: 0 },
        ],
        checkInTimeSnapshot: '14:00',
        checkOutTimeSnapshot: '12:00',
        status: 'REFUNDED',
        paymentMethod: 'SIMULATOR',
        guestName: PERSONAS.B.name,
        guestEmail: PERSONAS.B.email,
        guestPhone: '0900000102',
        cancelledAt: day(asOf, -1),
        cancellationReason: 'Đổi lịch demo',
        cancellationFee: '0',
        refundEstimate: '1800000',
        createdAt: day(asOf, -4),
      });
      await safeUpsert(tx.payment, refundedPaymentId, {
        reference: 'DEMO-PAY-B-REFUNDED',
        bookingId: refundedId,
        userId: B,
        provider: 'SIMULATOR',
        merchantReference: 'DEMO-MERCHANT-B-REFUNDED',
        providerTxnId: 'DEMO-TXN-B-REFUNDED',
        amount: '1800000',
        currency: 'VND',
        method: null,
        status: 'REFUNDED',
        idempotencyKey: ids('payment-key', 'b-refunded'),
        paidAt: day(asOf, -4),
        succeededAt: day(asOf, -4),
      });
      await safeUpsert(tx.refundRequest, ids('refund', 'b-refunded'), {
        bookingId: refundedId,
        paymentId: refundedPaymentId,
        requesterId: B,
        reviewerId: ADMIN,
        eventKey: 'CANCEL:DEMO-B-REFUNDED',
        idempotencyKey: ids('refund-key', 'b-refunded'),
        provider: 'SIMULATOR',
        providerRefundRef: 'DEMO-REFUND-B-REFUNDED',
        amount: '1800000',
        currency: 'VND',
        reason: 'Hủy trước 48 giờ',
        calculationBasis: {
          paidAmount: '1800000',
          refundPercent: 100,
          refundAmount: '1800000',
          source: 'demo-fixture',
        },
        status: 'COMPLETED',
        reviewReason: 'Duyệt hoàn tiền demo',
        reviewedAt: day(asOf, -1),
        completedAt: day(asOf, -1),
        createdAt: day(asOf, -1),
      });
      for (const [action, previousStatus, newStatus, offset] of [
        ['CHECK_IN', 'CONFIRMED', 'CHECKED_IN', -10],
        ['CHECK_OUT', 'CHECKED_IN', 'COMPLETED', -8],
      ]) {
        await safeUpsert(
          tx.bookingStayTransition,
          ids('stay', action.toLowerCase()),
          {
            bookingId: ids('booking', 'a-completed'),
            hotelId: h0,
            actorId: OWNER,
            action,
            previousStatus,
            newStatus,
            verificationMethod: 'MANUAL',
            idempotencyKey: ids('stay-key', action.toLowerCase()),
            happenedAt: day(asOf, offset),
            eventType: `DEMO_${action}`,
            correlationId: ids('correlation', action.toLowerCase()),
          },
        );
      }
      await safeUpsert(tx.review, ids('review', 'a-completed'), {
        bookingId: ids('booking', 'a-completed'),
        hotelId: h0,
        userId: A,
        rating: 5,
        cleanliness: 5,
        location: 5,
        service: 5,
        facilities: 4,
        comfort: 5,
        value: 5,
        title: 'Kỳ nghỉ dễ chịu',
        comment: 'Nhân viên nhiệt tình, phòng sạch và gần biển.',
        createdAt: day(asOf, -7),
      });
      await safeUpsert(tx.reviewReply, ids('reply', 'a-completed'), {
        reviewId: ids('review', 'a-completed'),
        authorId: OWNER,
        content: 'Cảm ơn bạn đã lưu trú tại khách sạn demo.',
        isVisible: true,
      });
      await tx.hotel.update({
        where: { id: h0 },
        data: { reviewCount: 1, reviewRatingSum: 5 },
      });
      for (const user of [A, B]) {
        const suffix = user === A ? 'a' : 'b';
        const hotelId = user === A ? h0 : h1;
        const wishlistId = ids('wishlist', suffix);
        await safeUpsert(tx.wishlist, wishlistId, {
          userId: user,
          name: 'Yêu thích demo',
          isDefault: true,
        });
        await safeUpsert(tx.favorite, ids('favorite', suffix), {
          wishlistId,
          hotelId,
        });
        await tx.hotelViewHistory.upsert({
          where: { userId_hotelId: { userId: user, hotelId } },
          create: {
            userId: user,
            hotelId,
            viewCount: 2,
            viewedAt: day(asOf, -2),
          },
          update: { viewCount: 2, viewedAt: day(asOf, -2) },
        });
        await safeUpsert(tx.hotelSearchHistory, ids('search', suffix), {
          userId: user,
          fingerprint: `demo-personas-${suffix}`,
          criteria: { city: user === A ? 'Đà Nẵng' : 'Hội An' },
          searchedAt: day(asOf, -2),
        });
        const conversationId = ids('conversation', suffix);
        await safeUpsert(tx.conversation, conversationId, {
          userId: user,
          ownerId: OWNER,
          hotelId,
          updatedAt: asOf,
        });
        await safeUpsert(tx.message, ids('message', `${suffix}-question`), {
          conversationId,
          senderId: user,
          content:
            user === A ? 'Khách sạn có hồ bơi không?' : 'Có chỗ đỗ xe không?',
          createdAt: day(asOf, -2),
        });
        await safeUpsert(tx.message, ids('message', `${suffix}-answer`), {
          conversationId,
          senderId: OWNER,
          content: user === A ? 'Có, khách sạn có hồ bơi.' : 'Có chỗ đỗ xe.',
          createdAt: day(asOf, -1),
        });
        await safeUpsert(tx.userNotification, ids('notification', suffix), {
          userId: user,
          type: 'BOOKING',
          title: 'Đặt phòng demo',
          body: `Xem đặt phòng ${suffix === 'a' ? 'DEMO-A-FUTURE' : 'DEMO-B-FUTURE'}`,
          data: { bookingId: ids('booking', `${suffix}-future`) },
          createdAt: day(asOf, -1),
        });
      }
      await safeUpsert(tx.userNotification, ids('notification', 'owner'), {
        userId: OWNER,
        type: 'BOOKING',
        title: 'Khách đặt phòng demo',
        body: 'Bạn có đặt phòng mới.',
        data: { bookingId: ids('booking', 'b-future') },
        createdAt: day(asOf, -1),
      });
    },
    { timeout: 120000, maxWait: 30000 },
  );
  const manifest = await verify(asOf);
  fs.mkdirSync(path.dirname(MANIFEST_FILE), { recursive: true });
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2));
}

async function verify(asOf) {
  const users = await prisma.user.findMany({
    where: { id: { startsWith: PREFIX } },
    select: { id: true, email: true, fullName: true, role: true, status: true, isActive: true },
  });
  const hotels = await prisma.hotel.findMany({
    where: { id: { startsWith: PREFIX } },
    include: { rooms: true, media: true },
  });
  const bookings = await prisma.booking.findMany({
    where: { id: { startsWith: PREFIX } },
    include: { hotel: true, room: true, payments: true, review: true },
  });
  const count = (actual, expected, name) => {
    if (actual !== expected)
      throw new Error(`${name}: expected ${expected}, got ${actual}`);
  };
  count(users.length, 4, 'users');
  for (const [id, email, fullName, role] of [
    [A, PERSONAS.A.email, PERSONAS.A.name, 'USER'],
    [B, PERSONAS.B.email, PERSONAS.B.name, 'USER'],
    [OWNER, PERSONAS.OWNER.email, PERSONAS.OWNER.name, 'HOTEL_OWNER'],
  ]) {
    const user = users.find((item) => item.id === id);
    if (!user || user.email !== email || user.fullName !== fullName || user.role !== role)
      throw new Error(`demo persona invalid: ${id}`);
  }
  const ownerApplication = await prisma.hotelOwnerApplication.findUnique({
    where: { id: ids('application', 'owner') },
    select: { userId: true, representativeName: true },
  });
  if (ownerApplication?.userId !== OWNER || ownerApplication.representativeName !== PERSONAS.OWNER.name)
    throw new Error('owner application persona invalid');
  count(hotels.length, 4, 'hotels');
  count(bookings.length, 5, 'bookings');
  count(
    hotels.filter((h) => h.status === 'APPROVED' && h.isVisible).length,
    3,
    'public hotels',
  );
  count(
    hotels.filter((h) => h.status === 'PENDING' && !h.isVisible).length,
    1,
    'pending hotels',
  );
  for (const h of hotels) {
    if (
      h.ownerId !== OWNER ||
      h.contactEmail !== PERSONAS.OWNER.email ||
      h.rooms.length !== 2 ||
      h.media.length !== 3 ||
      h.rooms.some(
        (r) =>
          r.hotelId !== h.id ||
          !h.media.some((m) => m.roomId === r.id && m.status === 'READY'),
      )
    )
      throw new Error(`hotel graph invalid: ${h.id}`);
    for (const m of h.media)
      if (!fs.existsSync(path.join(MEDIA_DIR, m.id)))
        throw new Error(`missing media: ${m.id}`);
  }
  for (const b of bookings) {
    if (
      ![A, B].includes(b.userId) ||
      b.guestName !== (b.userId === A ? PERSONAS.A.name : PERSONAS.B.name) ||
      b.guestEmail !== (b.userId === A ? PERSONAS.A.email : PERSONAS.B.email) ||
      b.hotel.ownerId !== OWNER ||
      b.hotelId !== b.room.hotelId ||
      b.checkIn >= b.checkOut ||
      b.payments.length !== 1 ||
      Number(b.payments[0].amount) !== Number(b.totalAmount)
    )
      throw new Error(`booking graph invalid: ${b.id}`);
    if (
      b.review &&
      (b.status !== 'COMPLETED' ||
        b.review.userId !== b.userId ||
        b.review.hotelId !== b.hotelId)
    )
      throw new Error(`review eligibility invalid: ${b.id}`);
    if (b.status === 'COMPLETED' && b.payments[0].status !== 'SUCCESS')
      throw new Error(`completed booking payment invalid: ${b.id}`);
    if (b.status === 'CANCELLED' && b.payments[0].status !== 'CANCELLED')
      throw new Error(`cancelled booking payment invalid: ${b.id}`);
    if (b.status === 'REFUNDED' && b.payments[0].status !== 'REFUNDED')
      throw new Error(`refunded booking payment invalid: ${b.id}`);
  }
  const refunds = await prisma.refundRequest.findMany({
    where: { id: { startsWith: PREFIX } },
    include: { payment: true, booking: true },
  });
  for (const refund of refunds) {
    if (
      refund.requesterId !== refund.booking.userId ||
      refund.payment.bookingId !== refund.bookingId ||
      refund.status !== 'COMPLETED' ||
      Number(refund.amount) > Number(refund.payment.amount)
    )
      throw new Error(`refund graph invalid: ${refund.id}`);
  }
  const blocks = await prisma.roomInventoryBlock.findMany({
    where: { id: { startsWith: PREFIX }, active: true },
  });
  for (const room of hotels.flatMap((h) => h.rooms)) {
    for (let offset = -15; offset <= 45; offset++) {
      const night = day(asOf, offset);
      const sold = bookings
        .filter(
          (b) =>
            b.roomId === room.id &&
            ['CONFIRMED', 'CHECKED_IN', 'COMPLETED'].includes(b.status) &&
            b.checkIn <= night &&
            night < b.checkOut,
        )
        .reduce((sum, b) => sum + b.roomCount, 0);
      const blocked = blocks
        .filter(
          (b) =>
            b.roomId === room.id &&
            b.startDate <= night &&
            night < b.endDateExclusive,
        )
        .reduce((sum, b) => sum + b.quantity, 0);
      if (sold + blocked > room.quantity)
        throw new Error(`overbooked: ${room.id} ${iso(night)}`);
    }
  }
  const counts = {
    users: users.length,
    ownerApplications: await prisma.hotelOwnerApplication.count({
      where: { id: { startsWith: PREFIX } },
    }),
    hotels: hotels.length,
    rooms: hotels.reduce((n, h) => n + h.rooms.length, 0),
    hotelMedia: await prisma.hotelMedia.count({
      where: { objectKey: { startsWith: 'demo-personas/' } },
    }),
    hotelSubmissions: await prisma.hotelSubmission.count({
      where: { id: { startsWith: PREFIX } },
    }),
    pricingRules: await prisma.roomPricingRule.count({
      where: { id: { startsWith: PREFIX } },
    }),
    inventoryBlocks: await prisma.roomInventoryBlock.count({
      where: { id: { startsWith: PREFIX } },
    }),
    ownerPromotions: await prisma.ownerPromotion.count({
      where: { id: { startsWith: PREFIX } },
    }),
    bookings: bookings.length,
    payments: await prisma.payment.count({
      where: { id: { startsWith: PREFIX } },
    }),
    refunds: await prisma.refundRequest.count({
      where: { id: { startsWith: PREFIX } },
    }),
    reviews: await prisma.review.count({
      where: { id: { startsWith: PREFIX } },
    }),
    reviewReplies: await prisma.reviewReply.count({
      where: { id: { startsWith: PREFIX } },
    }),
    conversations: await prisma.conversation.count({
      where: { id: { startsWith: PREFIX } },
    }),
    messages: await prisma.message.count({
      where: { id: { startsWith: PREFIX } },
    }),
    notifications: await prisma.userNotification.count({
      where: { id: { startsWith: PREFIX } },
    }),
  };
  count(counts.rooms, 8, 'rooms');
  count(counts.hotelMedia, 12, 'hotel and room media');
  count(counts.payments, 5, 'payments');
  count(counts.refunds, 1, 'refunds');
  count(counts.reviews, 1, 'reviews');
  count(counts.messages, 4, 'messages');
  count(counts.notifications, 3, 'notifications');
  const result = {
    version: VERSION,
    namespace: PREFIX,
    database: 'booking_travel_demo_personas',
    timezone: 'Asia/Ho_Chi_Minh',
    asOf: iso(asOf),
    generatedAt: new Date().toISOString(),
    counts,
    ids: {
      userA: A,
      userB: B,
      owner: OWNER,
      admin: ADMIN,
      hotels: hotels.map((h) => h.id),
      bookings: bookings.map((b) => b.id),
    },
    fixturePolicy:
      'Historical PAY_AT_HOTEL collection and SIMULATOR refund are local ledger fixtures, not provider callbacks.',
  };
  console.log(`VERIFY PASS ${JSON.stringify(counts)}`);
  return result;
}

async function main() {
  guard();
  const asOf = asOfDate();
  const mode = process.argv[2] || '--seed';
  if (mode === '--dry-run') {
    console.log(
      `DRY RUN asOf=${iso(asOf)}: 4 accounts, 4 hotels, 8 rooms, 5 bookings; no writes`,
    );
  } else if (mode === '--verify') {
    await verify(asOf);
  } else if (mode === '--seed') {
    await seed();
    console.log(`Seed complete. Credentials: ${SECRET_FILE} (ignored by Git).`);
  } else throw new Error('Use --seed, --verify or --dry-run');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
