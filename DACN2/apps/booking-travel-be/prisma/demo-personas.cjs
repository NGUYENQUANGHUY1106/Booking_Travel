/* Isolated, repeatable presentation data. Never point this script at the normal app database. */
const { PrismaClient } = require('@prisma/client');
const { hash, compare } = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const VERSION = 3;
const PREFIX = 'demo-personas-v1';
const HOTELS = require('./demo-personas-hotels.cjs');
const prisma = new PrismaClient();
const ROOT = path.resolve(__dirname, '../../..');
const SECRET_FILE = path.join(ROOT, '.env.demo.personas');
const MANIFEST_FILE = path.join(
  ROOT,
  '.local-media',
  'demo-personas-manifest.json',
);
const MEDIA_DIR = path.join(ROOT, '.local-media', 'demo-personas');
const ASSET_DIR = path.join(__dirname, 'demo-personas-media');
const ids = (kind, name) => `${PREFIX}-${kind}-${name}`;
const date = (value) => new Date(`${value}T00:00:00.000Z`);
const day = (base, offset) => new Date(base.getTime() + offset * 86400000);
const iso = (value) => value.toISOString().slice(0, 10);
const money = (value) => String(value);
const A = ids('user', 'mai-chi-phuoc');
const B = ids('user', 'nguyen-quang-huy');
const OWNER = ids('user', 'tran-minh-quan');
const ADMIN = ids('user', 'admin');
const NORTH_OWNER = ids('user', 'owner-north');
const SOUTH_OWNER = ids('user', 'owner-south');
const PERSONAS = {
  A: { email: 'mai.chi.phuoc.booking@example.com', name: 'Mai Chí Phước' },
  B: { email: 'nguyen.quang.huy.booking@example.com', name: 'Nguyễn Quang Huy' },
  OWNER: { email: 'tran.minh.quan.booking@example.com', name: 'Trần Minh Quân' },
};
const SUPPORT_OWNERS = [
  { id: NORTH_OWNER, email: 'le.thu.lan.booking@example.com', name: 'Lê Thu Lan', phone: '0900000201', brand: 'Những Ngày Bắc Bộ' },
  { id: SOUTH_OWNER, email: 'pham.bao.trang.booking@example.com', name: 'Phạm Bảo Trang', phone: '0900000202', brand: 'Nhà Và Nắng Phương Nam' },
];
const SUPPORT_GUEST_NAMES = [
  'Hoàng Minh Anh', 'Đỗ Gia Bảo', 'Vũ Thảo Nhi', 'Phan Quốc Khánh',
  'Trịnh Hà My', 'Bùi Đức Thành', 'Lâm Ngọc Ánh', 'Ngô Thành Long',
  'Cao Minh Châu', 'Dương Khánh Linh', 'Tạ Quốc Việt', 'Phùng Mai Hoa',
];
const SUPPORT_GUESTS = SUPPORT_GUEST_NAMES.map((name, index) => ({
  id: ids('user', `guest-${String(index + 1).padStart(2, '0')}`),
  email: `khach.${String(index + 1).padStart(2, '0')}@example.com`,
  name,
  phone: `09000003${String(index + 1).padStart(2, '0')}`,
}));
const PUBLIC_HOTELS = HOTELS.filter((hotel) => hotel.key !== 'pending');
const hotelOwnerId = (hotel) => hotel.owner === 'north' ? NORTH_OWNER : hotel.owner === 'south' ? SOUTH_OWNER : OWNER;
const hotelOwnerEmail = (hotel) => hotel.owner === 'north' ? SUPPORT_OWNERS[0].email : hotel.owner === 'south' ? SUPPORT_OWNERS[1].email : PERSONAS.OWNER.email;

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
      'quantri.booking@example.com',
      'Ngọc Anh Quản trị',
      'ADMIN',
      pw.DEMO_ADMIN_PASSWORD,
      '0900000104',
    ],
  ];
  const extraUsers = [
    ...SUPPORT_OWNERS.map((owner) => [owner.id, owner.email, owner.name, 'HOTEL_OWNER', null, owner.phone]),
    ...SUPPORT_GUESTS.map((guest) => [guest.id, guest.email, guest.name, 'USER', null, guest.phone]),
  ];
  for (const user of extraUsers) users.push(user);
  const hashes = await Promise.all(
    users.map(async ([id, email, , , password]) => {
      const existing = await prisma.user.findUnique({
        where: { id },
        select: { id: true, passwordHash: true },
      });
      const collision = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (collision && collision.id !== id)
        throw new Error(`Demo email collision: ${email}`);
      if (!password) return existing?.passwordHash || hash(randomBytes(27).toString('base64url'), 12);
      return existing && (await compare(password, existing.passwordHash))
        ? existing.passwordHash
        : hash(password, 12);
    }),
  );
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  for (const hotel of HOTELS) {
    const target = path.join(MEDIA_DIR, `demopersona${hotel.key}cover`);
    fs.copyFileSync(path.join(ASSET_DIR, `${hotel.asset}-cover.jpg`), target);
    for (let index = 0; index < 2; index++) {
      const roomTarget = path.join(
        MEDIA_DIR,
        `demopersona${hotel.key}room${index + 1}`,
      );
      fs.copyFileSync(path.join(ASSET_DIR, `${hotel.asset}-room-${index + 1}.jpg`), roomTarget);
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
          createdAt: day(asOf, -270),
          passwordHash: hashes[index],
          status: 'ACTIVE',
          isActive: true,
          emailVerifiedAt: asOf,
          termsAcceptedAt: asOf,
          nationality: 'Việt Nam',
          address: 'Việt Nam',
          displayLanguage: 'vi',
          displayCurrency: 'VND',
        });
      }
      await safeUpsert(tx.adminProfile, ids('profile', 'admin'), {
        userId: ADMIN,
        title: 'Quản trị hệ thống',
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
        businessName: 'Nhà Mây Miền Trung',
        businessAddress: '24 Võ Nguyên Giáp, Đà Nẵng',
        representativeName: PERSONAS.OWNER.name,
        businessPhone: '0900000103',
        accommodationType: 'HOTEL',
        submittedAt: day(asOf, -255),
        reviewedAt: day(asOf, -253),
        reviewedById: ADMIN,
        approvalNote: 'Thông tin cơ sở phù hợp.',
        reviewHistory: [],
      });
      await safeUpsert(tx.hotelOwnerProfile, ids('profile', 'owner'), {
        userId: OWNER,
        isActive: true,
        verifiedAt: day(asOf, -253),
      });
      for (const owner of SUPPORT_OWNERS) {
        const suffix = owner.id === NORTH_OWNER ? 'north' : 'south';
        await safeUpsert(tx.hotelOwnerApplication, ids('application', suffix), {
          userId: owner.id,
          status: 'VERIFIED',
          version: 1,
          revision: 1,
          businessName: owner.brand,
          businessAddress: suffix === 'north' ? 'Hà Nội, Việt Nam' : 'TP. Hồ Chí Minh, Việt Nam',
          representativeName: owner.name,
          businessPhone: owner.phone,
          accommodationType: 'HOTEL',
          submittedAt: day(asOf, -255),
          reviewedAt: day(asOf, -253),
          reviewedById: ADMIN,
          approvalNote: 'Thông tin cơ sở phù hợp.',
          reviewHistory: [],
        });
        await safeUpsert(tx.hotelOwnerProfile, ids('profile', suffix), {
          userId: owner.id,
          isActive: true,
          verifiedAt: day(asOf, -253),
        });
        await safeUpsert(tx.ownerApplicationAudit, ids('audit', `${suffix}-approved`), {
          applicationId: ids('application', suffix), applicantId: owner.id,
          actorId: ADMIN, action: 'APPROVE', oldStatus: 'PENDING',
          newStatus: 'VERIFIED', version: 1,
          reason: 'Thông tin cơ sở phù hợp.', createdAt: day(asOf, -253),
        });
      }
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
          reason: 'Thông tin cơ sở phù hợp.',
          createdAt: day(asOf, -253),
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
        const ownerId = hotelOwnerId(hotel);
        const pending = hotel.key === 'pending';
        const mediaId = `demopersona${hotel.key}cover`;
        await safeUpsert(tx.hotel, hotelId, {
          ownerId,
          createdAt: day(asOf, pending ? -3 : -240),
          name: hotel.name,
          slug: hotel.slug,
          description: hotel.description,
          addressLine: hotel.address,
          city: hotel.city,
          province: hotel.province,
          latitude: hotel.lat,
          longitude: hotel.lng,
          accommodationType: hotel.type,
          contactEmail: hotelOwnerEmail(hotel),
          contactPhone: hotel.owner === 'north' ? SUPPORT_OWNERS[0].phone : hotel.owner === 'south' ? SUPPORT_OWNERS[1].phone : '0900000103',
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
          ownerId,
          version: 1,
          snapshot: { name: hotel.name, address: hotel.address },
          status: pending ? 'PENDING' : 'APPROVED',
          submittedAt: day(asOf, pending ? -1 : -238),
          decidedById: pending ? null : ADMIN,
          decidedAt: pending ? null : day(asOf, -236),
        });
        await safeUpsert(
          tx.hotelSubmissionAudit,
          ids('audit', `hotel-${hotel.key}`),
          {
            submissionId: ids('submission', hotel.key),
            actorId: pending ? ownerId : ADMIN,
            action: pending ? 'SUBMIT' : 'APPROVE',
            oldStatus: pending ? 'DRAFT' : 'PENDING',
            newStatus: pending ? 'PENDING' : 'APPROVED',
            hotelId,
            version: 1,
            createdAt: day(asOf, pending ? -1 : -236),
            requestId: ids('request', hotel.key),
          },
        );
        const size = fs.statSync(path.join(MEDIA_DIR, mediaId)).size;
        await safeUpsert(tx.hotelMedia, mediaId, {
          hotelId,
          roomId: null,
          ownerId,
          objectKey: `demo-personas/${hotel.key}/cover.jpg`,
          mimeType: 'image/jpeg',
          expectedSize: size,
          status: 'READY',
          sortOrder: 0,
          isCover: true,
          verifiedAt: day(asOf, pending ? -2 : -239),
          deletedAt: null,
        });
        for (let index = 0; index < 2; index++) {
          const roomId = ids('room', `${hotel.key}-${index + 1}`);
          await safeUpsert(tx.room, roomId, {
            hotelId,
            createdAt: day(asOf, pending ? -3 : -240),
            name: hotel.rooms[index],
            type: index ? 'FAMILY' : 'STANDARD',
            description: `${hotel.rooms[index]} tại ${hotel.name}.`,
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
            ownerId,
            objectKey: `demo-personas/${hotel.key}/room-${index + 1}.jpg`,
            mimeType: 'image/jpeg',
            expectedSize: fs.statSync(path.join(MEDIA_DIR, roomMediaId)).size,
            status: 'READY',
            sortOrder: 0,
            isCover: true,
            verifiedAt: day(asOf, pending ? -2 : -239),
            deletedAt: null,
          });
          await safeUpsert(
            tx.roomPricingRule,
            ids('price', `${hotel.key}-${index + 1}`),
            {
              roomId,
              kind: 'SEASON',
              label: 'Mùa cao điểm',
              startDate: day(asOf, 14),
              endDateExclusive: day(asOf, 21),
              price: money(hotel.base + index * 250000 + 100000),
              active: true,
              createdById: ownerId,
              updatedById: ownerId,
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
        reason: 'Bảo trì điều hòa',
        active: true,
        idempotencyKey: ids('block-key', 'danang'),
      });
      await safeUpsert(tx.ownerPromotion, ids('promotion', 'danang'), {
        code: 'MAYGIO10',
        hotelId: h0,
        title: 'Nắng sớm Mỹ An giảm 10%',
        description: 'Ưu đãi cho kỳ nghỉ tại Mây Gió Mỹ An.',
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
          key: 'a-historical',
          user: A,
          hotel: HOTELS[1],
          roomId: r1,
          start: -50,
          end: -48,
          status: 'COMPLETED',
          amount: 1240000,
          method: 'PAY_AT_HOTEL',
        },
        {
          key: 'b-historical',
          user: B,
          hotel: HOTELS[2],
          roomId: ids('room', 'hue-1'),
          start: -42,
          end: -40,
          status: 'COMPLETED',
          amount: 1500000,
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
      for (let index = 0; index < 60; index++) {
        const guest = SUPPORT_GUESTS[index % SUPPORT_GUESTS.length];
        const month = Math.floor(index / SUPPORT_GUESTS.length);
        const hotel = PUBLIC_HOTELS[(index * 7 + month) % PUBLIC_HOTELS.length];
        const start = -175 + month * 30 + (index % SUPPORT_GUESTS.length) * 2;
        const roomIndex = (index + month) % 2;
        bookings.push({
          key: `guest-${String(index + 1).padStart(3, '0')}`,
          user: guest.id,
          hotel,
          roomId: ids('room', `${hotel.key}-${roomIndex + 1}`),
          roomIndex,
          start,
          end: start + 2,
          status: 'COMPLETED',
          amount: 2 * (hotel.base + roomIndex * 250000),
          method: 'PAY_AT_HOTEL',
        });
      }
      const guestById = new Map([
        [A, { ...PERSONAS.A, phone: '0900000101' }],
        [B, { ...PERSONAS.B, phone: '0900000102' }],
        ...SUPPORT_GUESTS.map((guest) => [guest.id, guest]),
      ]);
      for (const b of bookings) {
        const bookingId = ids('booking', b.key);
        const bookingCode = `BT-${String(bookings.indexOf(b) + 1).padStart(6, '0')}`;
        const hotelId = ids('hotel', b.hotel.key);
        const guest = guestById.get(b.user);
        const ownerId = hotelOwnerId(b.hotel);
        const roomIndex = b.roomIndex || 0;
        await safeUpsert(tx.booking, bookingId, {
          code: bookingCode,
          userId: b.user,
          hotelId,
          roomId: b.roomId,
          hotelNameSnapshot: b.hotel.name,
          hotelAddressSnapshot: `${b.hotel.address}, ${b.hotel.city}`,
          roomNameSnapshot: b.hotel.rooms[roomIndex],
          roomTypeSnapshot: roomIndex ? 'FAMILY' : 'STANDARD',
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
          guestName: guest.name,
          guestEmail: guest.email,
          guestPhone: guest.phone,
          createdAt: day(asOf, b.start < 0 ? b.start - 8 : -3),
          cancelledAt: b.status === 'CANCELLED' ? day(asOf, -1) : null,
          cancellationReason:
            b.status === 'CANCELLED' ? 'Thay đổi kế hoạch di chuyển' : null,
          actualCheckInAt: b.status === 'COMPLETED' ? day(asOf, b.start) : null,
          actualCheckOutAt: b.status === 'COMPLETED' ? day(asOf, b.end) : null,
          completedAt: b.status === 'COMPLETED' ? day(asOf, b.end) : null,
          checkedInById: b.status === 'COMPLETED' ? ownerId : null,
          checkedOutById: b.status === 'COMPLETED' ? ownerId : null,
        });
        await safeUpsert(tx.payment, ids('payment', b.key), {
          reference: `PAY-${bookingCode}`,
          bookingId,
          userId: b.user,
          provider: 'PROPERTY',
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
          collectedById: b.status === 'COMPLETED' ? ownerId : null,
          propertyCollectionMethod: b.status === 'COMPLETED' ? 'CASH' : null,
          paidAt: b.status === 'COMPLETED' ? day(asOf, b.start) : null,
          succeededAt: b.status === 'COMPLETED' ? day(asOf, b.start) : null,
        });
      }
      const refundedId = ids('booking', 'b-refunded');
      const refundedPaymentId = ids('payment', 'b-refunded');
      await safeUpsert(tx.booking, refundedId, {
        code: 'BT-000067',
        userId: B,
        hotelId: h0,
        roomId: r0,
        hotelNameSnapshot: HOTELS[0].name,
        hotelAddressSnapshot: `${HOTELS[0].address}, ${HOTELS[0].city}`,
        roomNameSnapshot: HOTELS[0].rooms[0],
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
        cancellationReason: 'Đổi lịch di chuyển',
        cancellationFee: '0',
        refundEstimate: '1800000',
        createdAt: day(asOf, -4),
      });
      await safeUpsert(tx.payment, refundedPaymentId, {
        reference: 'PAY-BT-000067',
        bookingId: refundedId,
        userId: B,
        provider: 'SIMULATOR',
        merchantReference: 'MERCHANT-BT-000067',
        providerTxnId: 'TXN-BT-000067',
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
        eventKey: 'CANCEL:BT-000067',
        idempotencyKey: ids('refund-key', 'b-refunded'),
        provider: 'SIMULATOR',
        providerRefundRef: 'REFUND-BT-000067',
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
        reviewReason: 'Hoàn tiền theo điều kiện hủy.',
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
            eventType: `MANUAL_${action}`,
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
        content: 'Cảm ơn bạn đã lưu trú tại Mây Gió Mỹ An.',
        isVisible: true,
      });
      const reviewTexts = [
        'Phòng sạch, nhân viên hướng dẫn tận tình.',
        'Vị trí thuận tiện để đi bộ và ăn uống quanh khu phố.',
        'Bữa sáng vừa miệng, không gian yên tĩnh.',
        'Phòng đủ rộng cho chuyến đi của gia đình.',
        'Thủ tục nhận phòng nhanh, giường ngủ thoải mái.',
        'Khung cảnh đẹp, buổi sáng rất dễ chịu.',
      ];
      const reviewedBookings = [
        bookings.find((booking) => booking.key === 'a-historical'),
        bookings.find((booking) => booking.key === 'b-historical'),
        ...bookings.filter((booking) => booking.key.startsWith('guest-')).filter((_, index) => index % 2 === 0),
      ];
      for (const [index, booking] of reviewedBookings.entries()) {
        const rating = [5, 4, 5, 3, 4, 5][index % 6];
        await safeUpsert(tx.review, ids('review', booking.key), {
          bookingId: ids('booking', booking.key),
          hotelId: ids('hotel', booking.hotel.key),
          userId: booking.user,
          rating,
          cleanliness: rating,
          location: rating,
          service: rating,
          facilities: rating,
          comfort: rating,
          value: rating,
          title: ['Chuyến đi dễ chịu', 'Vị trí thuận tiện', 'Phòng thoải mái'][index % 3],
          comment: reviewTexts[index % reviewTexts.length],
          createdAt: day(asOf, booking.end + 1),
        });
        if (index % 3 === 0) await safeUpsert(tx.reviewReply, ids('reply', booking.key), {
          reviewId: ids('review', booking.key),
          authorId: hotelOwnerId(booking.hotel),
          content: `Cảm ơn bạn đã chọn ${booking.hotel.name}. Mong được đón bạn lần sau.`,
          isVisible: true,
        });
      }
      for (const hotel of HOTELS) {
        const hotelId = ids('hotel', hotel.key);
        const ratings = await tx.review.aggregate({
          where: { hotelId, deletedAt: null, hiddenAt: null },
          _count: { id: true }, _sum: { rating: true },
        });
        await tx.hotel.update({ where: { id: hotelId }, data: {
          reviewCount: ratings._count.id, reviewRatingSum: ratings._sum.rating || 0,
        } });
      }
      for (const user of [A, B]) {
        const suffix = user === A ? 'a' : 'b';
        const hotelId = user === A ? h0 : h1;
        const wishlistId = ids('wishlist', suffix);
        await safeUpsert(tx.wishlist, wishlistId, {
          userId: user,
        name: 'Chỗ ở yêu thích',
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
        const moreCities = user === A ? ['Hội An', 'Huế', 'Nha Trang'] : ['Huế', 'Đà Lạt', 'Cần Thơ'];
        for (const [index, city] of moreCities.entries()) {
          await safeUpsert(tx.hotelSearchHistory, ids('search', `${suffix}-${index + 1}`), {
            userId: user,
            fingerprint: `demo-personas-${suffix}-${index + 1}`,
            criteria: { city, adults: 2 },
            searchedAt: day(asOf, -index - 5),
          });
        }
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
          title: 'Đặt phòng sắp tới',
          body: `Xem đặt phòng ${suffix === 'a' ? 'BT-000004' : 'BT-000005'}`,
          data: { bookingId: ids('booking', `${suffix}-future`) },
          createdAt: day(asOf, -1),
        });
      }
      const guestQuestions = [
        'Khách sạn có chỗ gửi hành lý sau khi trả phòng không?',
        'Bữa sáng bắt đầu từ mấy giờ?',
        'Mình có thể nhận phòng muộn không?',
        'Có chỗ đỗ xe máy không?',
      ];
      const ownerAnswers = [
        'Bạn có thể gửi hành lý tại quầy lễ tân sau khi trả phòng.',
        'Bữa sáng bắt đầu từ 7 giờ tại khu ăn uống.',
        'Bạn vui lòng báo giờ đến dự kiến để chúng tôi hỗ trợ.',
        'Có khu vực gửi xe cho khách lưu trú.',
      ];
      for (const [index, guest] of SUPPORT_GUESTS.entries()) {
        const hotel = PUBLIC_HOTELS[(index * 7) % PUBLIC_HOTELS.length];
        const hotelId = ids('hotel', hotel.key);
        const ownerId = hotelOwnerId(hotel);
        const suffix = `guest-${String(index + 1).padStart(2, '0')}`;
        const conversationId = ids('conversation', suffix);
        await safeUpsert(tx.conversation, conversationId, {
          userId: guest.id, ownerId, hotelId, updatedAt: day(asOf, -index),
        });
        await safeUpsert(tx.message, ids('message', `${suffix}-question`), {
          conversationId, senderId: guest.id, content: guestQuestions[index % 4],
          createdAt: day(asOf, -index - 1),
        });
        await safeUpsert(tx.message, ids('message', `${suffix}-answer`), {
          conversationId, senderId: ownerId, content: ownerAnswers[index % 4],
          createdAt: day(asOf, -index),
        });
        await safeUpsert(tx.hotelSearchHistory, ids('search', suffix), {
          userId: guest.id,
          fingerprint: `demo-personas-${suffix}`,
          criteria: { city: hotel.city, adults: 2 },
          searchedAt: day(asOf, -index - 2),
        });
        await tx.hotelViewHistory.upsert({
          where: { userId_hotelId: { userId: guest.id, hotelId } },
          create: { userId: guest.id, hotelId, viewCount: 2, viewedAt: day(asOf, -index - 1) },
          update: { viewCount: 2, viewedAt: day(asOf, -index - 1) },
        });
        await safeUpsert(tx.userNotification, ids('notification', suffix), {
          userId: guest.id, type: 'BOOKING',
          title: 'Chuyến đi của bạn', body: `Xem lại kỳ nghỉ tại ${hotel.name}.`,
          data: { bookingId: ids('booking', `guest-${String(index + 1).padStart(3, '0')}`) },
          createdAt: day(asOf, -index),
        });
      }
      await safeUpsert(tx.hotelReport, ids('report', 'hotel-open'), {
        bookingId: ids('booking', 'guest-001'),
        hotelId: ids('hotel', bookings.find((booking) => booking.key === 'guest-001').hotel.key),
        reporterId: SUPPORT_GUESTS[0].id,
        reason: 'INCORRECT_INFORMATION',
        description: 'Giờ phục vụ bữa sáng ghi trên trang chỗ ở chưa khớp với thông tin tại quầy.',
        evidenceUrls: [], status: 'OPEN', createdAt: day(asOf, -2),
      });
      await safeUpsert(tx.reviewReport, ids('report', 'review-open'), {
        reviewId: ids('review', 'guest-001'),
        reporterId: B,
        reason: 'MISLEADING',
        snapshot: reviewTexts[2],
        description: 'Cần kiểm tra nội dung đánh giá trước khi kết luận.',
        status: 'OPEN', createdAt: day(asOf, -1),
      });
      await safeUpsert(tx.userNotification, ids('notification', 'owner'), {
        userId: OWNER,
        type: 'BOOKING',
        title: 'Khách đặt phòng mới',
        body: 'Bạn có đặt phòng mới.',
        data: { bookingId: ids('booking', 'b-future') },
        createdAt: day(asOf, -1),
      });
    },
    { timeout: 300000, maxWait: 30000 },
  );
  const manifest = await verify(asOf);
  fs.mkdirSync(path.dirname(MANIFEST_FILE), { recursive: true });
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2));
}

async function verify(asOf) {
  const users = await prisma.user.findMany({
    where: { id: { startsWith: PREFIX } },
    select: { id: true, email: true, fullName: true, role: true, status: true, isActive: true, createdAt: true },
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
  const noDemoLabel = (value, context) => {
    if (typeof value === 'string' && /demo/i.test(value))
      throw new Error(`public label contains demo: ${context}`);
  };
  count(users.length, 4 + SUPPORT_OWNERS.length + SUPPORT_GUESTS.length, 'users');
  for (const [id, email, fullName, role] of [
    [A, PERSONAS.A.email, PERSONAS.A.name, 'USER'],
    [B, PERSONAS.B.email, PERSONAS.B.name, 'USER'],
    [OWNER, PERSONAS.OWNER.email, PERSONAS.OWNER.name, 'HOTEL_OWNER'],
  ]) {
    const user = users.find((item) => item.id === id);
    if (!user || user.email !== email || user.fullName !== fullName || user.role !== role)
      throw new Error(`demo persona invalid: ${id}`);
  }
  for (const user of users) {
    noDemoLabel(user.email, `user email ${user.id}`);
    noDemoLabel(user.fullName, `user name ${user.id}`);
  }
  const oldEmails = [
    'mai.chi.phuoc.demo@example.com', 'nguyen.quang.huy.demo@example.com',
    'tran.minh.quan.demo@example.com', 'demo.admin@example.com',
  ];
  count(await prisma.user.count({ where: { email: { in: oldEmails } } }), 0, 'retired emails');
  const ownerApplication = await prisma.hotelOwnerApplication.findUnique({
    where: { id: ids('application', 'owner') },
    select: { userId: true, representativeName: true },
  });
  if (ownerApplication?.userId !== OWNER || ownerApplication.representativeName !== PERSONAS.OWNER.name)
    throw new Error('owner application persona invalid');
  count(hotels.length, HOTELS.length, 'hotels');
  count(bookings.length, 67, 'bookings');
  count(
    hotels.filter((h) => h.status === 'APPROVED' && h.isVisible).length,
    PUBLIC_HOTELS.length,
    'public hotels',
  );
  count(
    hotels.filter((h) => h.status === 'PENDING' && !h.isVisible).length,
    1,
    'pending hotels',
  );
  for (const h of hotels) {
    const expected = HOTELS.find((item) => ids('hotel', item.key) === h.id);
    const ratings = await prisma.review.aggregate({
      where: { hotelId: h.id, deletedAt: null, hiddenAt: null },
      _count: { id: true }, _sum: { rating: true },
    });
    if (
      !expected ||
      h.ownerId !== hotelOwnerId(expected) ||
      h.contactEmail !== hotelOwnerEmail(expected) ||
      h.reviewCount !== ratings._count.id ||
      h.reviewRatingSum !== (ratings._sum.rating || 0) ||
      h.rooms.length !== 2 ||
      h.media.length !== 3 ||
      h.rooms.some(
        (r) =>
          r.hotelId !== h.id ||
          !h.media.some((m) => m.roomId === r.id && m.status === 'READY'),
      )
    )
      throw new Error(`hotel graph invalid: ${h.id}`);
    noDemoLabel(h.name, `hotel name ${h.id}`);
    noDemoLabel(h.description, `hotel description ${h.id}`);
    for (const room of h.rooms) noDemoLabel(room.name, `room name ${room.id}`);
    for (const m of h.media)
      if (!fs.existsSync(path.join(MEDIA_DIR, m.id)))
        throw new Error(`missing media: ${m.id}`);
  }
  for (const b of bookings) {
    const guest = users.find((user) => user.id === b.userId);
    if (
      !guest ||
      guest.createdAt > b.createdAt ||
      b.hotel.createdAt > b.createdAt ||
      b.room.createdAt > b.createdAt ||
      b.guestName !== guest.fullName ||
      b.guestEmail !== guest.email ||
      b.hotel.ownerId !== hotelOwnerId(HOTELS.find((hotel) => ids('hotel', hotel.key) === b.hotelId)) ||
      b.hotelId !== b.room.hotelId ||
      b.checkIn >= b.checkOut ||
      b.adults > b.room.capacityAdults * b.roomCount ||
      b.children > b.room.capacityChildren * b.roomCount ||
      b.nights !== Math.round((b.checkOut - b.checkIn) / 86400000) ||
      !Array.isArray(b.nightlyRatesSnapshot) ||
      b.nightlyRatesSnapshot.reduce((sum, night) => sum + Number(night.price), 0) !== Number(b.totalAmount) ||
      b.payments.length !== 1 ||
      Number(b.payments[0].amount) !== Number(b.totalAmount) ||
      b.payments[0].currency !== 'VND'
    )
      throw new Error(`booking graph invalid: ${b.id}`);
    noDemoLabel(b.code, `booking code ${b.id}`);
    noDemoLabel(b.payments[0].reference, `payment reference ${b.id}`);
    if (
      b.review &&
      (b.status !== 'COMPLETED' ||
        b.review.userId !== b.userId ||
        b.review.hotelId !== b.hotelId ||
        b.review.createdAt < b.completedAt)
    )
      throw new Error(`review eligibility invalid: ${b.id}`);
    if (b.status === 'COMPLETED' && b.payments[0].status !== 'SUCCESS')
      throw new Error(`completed booking payment invalid: ${b.id}`);
    if (b.status === 'CANCELLED' && b.payments[0].status !== 'CANCELLED')
      throw new Error(`cancelled booking payment invalid: ${b.id}`);
    if (b.status === 'REFUNDED' && b.payments[0].status !== 'REFUNDED')
      throw new Error(`refunded booking payment invalid: ${b.id}`);
  }
  const completedAmount = bookings.filter((b) => b.status === 'COMPLETED')
    .reduce((sum, b) => sum + Number(b.totalAmount), 0);
  const collectedAmount = bookings.flatMap((b) => b.payments)
    .filter((payment) => payment.status === 'SUCCESS' && payment.method === 'PAY_AT_HOTEL')
    .reduce((sum, payment) => sum + Number(payment.amount), 0);
  if (completedAmount !== collectedAmount)
    throw new Error(`completed/pay-at-hotel ledger mismatch: ${completedAmount} / ${collectedAmount}`);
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
  const hotelReports = await prisma.hotelReport.findMany({
    where: { id: { startsWith: PREFIX } }, include: { booking: true },
  });
  if (hotelReports.some((report) => report.booking?.hotelId !== report.hotelId || report.booking?.userId !== report.reporterId))
    throw new Error('hotel report graph invalid');
  const reviewReports = await prisma.reviewReport.findMany({
    where: { id: { startsWith: PREFIX } }, include: { review: true },
  });
  if (reviewReports.some((report) => !report.review || report.review.status === 'HIDDEN'))
    throw new Error('review report graph invalid');
  const blocks = await prisma.roomInventoryBlock.findMany({
    where: { id: { startsWith: PREFIX }, active: true },
  });
  for (const room of hotels.flatMap((h) => h.rooms)) {
    for (let offset = -185; offset <= 45; offset++) {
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
    hotelReports: await prisma.hotelReport.count({
      where: { id: { startsWith: PREFIX } },
    }),
    reviewReports: await prisma.reviewReport.count({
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
  count(counts.rooms, HOTELS.length * 2, 'rooms');
  count(counts.hotelMedia, HOTELS.length * 3, 'hotel and room media');
  count(counts.payments, 67, 'payments');
  count(counts.refunds, 1, 'refunds');
  count(counts.reviews, 33, 'reviews');
  count(counts.hotelReports, 1, 'hotel reports');
  count(counts.reviewReports, 1, 'review reports');
  count(counts.conversations, 14, 'conversations');
  count(counts.messages, 28, 'messages');
  count(counts.notifications, 15, 'notifications');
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
      `DRY RUN asOf=${iso(asOf)}: 18 accounts, 13 hotels, 26 rooms, 67 bookings; no writes`,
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
