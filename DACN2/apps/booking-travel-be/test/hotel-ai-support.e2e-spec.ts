import { randomUUID } from 'node:crypto';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { HotelStatus, HotelSubmissionStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { AssistantProvider } from '../src/modules/ai/assistant-provider';
import { ChatService } from '../src/modules/chat/chat.service';
import { HotelAiSupportService } from '../src/modules/chat/hotel-ai-support.service';

const db = process.env.RUN_DB_CHAT_AI_E2E === '1' ? describe : describe.skip;

db('ST-AI-12 approved source, draft visibility, handoff and ownership', () => {
  const tag = randomUUID();
  const ownerA = `ai12-owner-a-${tag}`;
  const ownerB = `ai12-owner-b-${tag}`;
  const guest = `ai12-guest-${tag}`;
  const hotelA = `ai12-hotel-a-${tag}`;
  const hotelB = `ai12-hotel-b-${tag}`;
  const conversationId = `ai12-conv-${tag}`;
  const prisma = new PrismaService();
  const complete = jest.fn(({ draftAnswer }: { draftAnswer: string }) =>
    Promise.resolve({
      answer: `Thông tin khách sạn: ${draftAnswer}`,
      provider: 'test',
      model: 'test',
    }),
  );
  const provider = {
    configured: () => true,
    complete,
  } as unknown as AssistantProvider;
  const support = new HotelAiSupportService(prisma, provider);
  const chat = new ChatService(prisma);

  beforeAll(async () => {
    await prisma.$connect();
    for (const [id, role] of [
      [ownerA, UserRole.HOTEL_OWNER],
      [ownerB, UserRole.HOTEL_OWNER],
      [guest, UserRole.USER],
    ] as const) {
      await prisma.user.create({
        data: {
          id,
          email: `${id}@example.invalid`,
          fullName: id,
          passwordHash: 'unused',
          role,
          status: 'ACTIVE',
          isActive: true,
        },
      });
    }
    for (const [id, ownerId, hour] of [
      [hotelA, ownerA, '14:00'],
      [hotelB, ownerB, '16:00'],
    ] as const) {
      await prisma.hotel.create({
        data: {
          id,
          ownerId,
          name: id,
          slug: id,
          status: HotelStatus.APPROVED,
          isVisible: true,
          profileVersion: 1,
        },
      });
      await prisma.hotelSubmission.create({
        data: {
          hotelId: id,
          ownerId,
          version: 1,
          status: HotelSubmissionStatus.APPROVED,
          snapshot: { name: id, checkInTime: hour, checkOutTime: '11:00' },
        },
      });
    }
    await prisma.conversation.create({
      data: {
        id: conversationId,
        userId: guest,
        ownerId: ownerA,
        hotelId: hotelA,
      },
    });
    await prisma.hotelAiSupportConfig.create({
      data: { hotelId: hotelA, enabled: true, updatedById: ownerA },
    });
  });

  afterAll(async () => {
    try {
      await prisma.hotelAiSupportDraft.deleteMany({
        where: { conversationId },
      });
      await prisma.message.deleteMany({ where: { conversationId } });
      await prisma.conversation.deleteMany({ where: { id: conversationId } });
      await prisma.hotelAiSupportConfig.deleteMany({
        where: { hotelId: { in: [hotelA, hotelB] } },
      });
      await prisma.hotelAiSupportAudit.deleteMany({
        where: { hotelId: { in: [hotelA, hotelB] } },
      });
      await prisma.hotelSubmission.deleteMany({
        where: { hotelId: { in: [hotelA, hotelB] } },
      });
      await prisma.hotel.deleteMany({
        where: { id: { in: [hotelA, hotelB] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [ownerA, ownerB, guest] } },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('uses only this hotel approved version and never returns another owner knowledge', async () => {
    const preview = await support.preview(
      ownerA,
      hotelA,
      'Mấy giờ nhận phòng?',
    );
    expect(preview).toMatchObject({
      status: 'DRAFT',
      answer: 'Thông tin khách sạn: 14:00',
      sourceRefs: [{ hotelId: hotelA, sourceType: 'checkInTime', version: 1 }],
    });
    await expect(
      support.preview(ownerB, hotelA, 'Mấy giờ nhận phòng?'),
    ).rejects.toBeInstanceOf(NotFoundException);
    const other = await support.preview(ownerB, hotelB, 'Mấy giờ nhận phòng?');
    expect(other).toMatchObject({ answer: 'Thông tin khách sạn: 16:00' });
  });

  it('auto-sends grounded hotel facts once and hands private questions to the owner', async () => {
    const question = await chat.sendMessage(
      conversationId,
      guest,
      'Mấy giờ nhận phòng?',
      `ai12-${randomUUID()}`,
    );
    await support.processMessage(question.id);
    expect(await support.ownerDrafts(ownerA, conversationId)).toHaveLength(0);
    await expect(
      support.ownerDrafts(ownerB, conversationId),
    ).rejects.toBeInstanceOf(NotFoundException);
    const guestMessages = await chat.listMessages(conversationId, guest);
    expect(guestMessages).toHaveLength(2);
    expect(guestMessages[1]).toMatchObject({
      senderId: ownerA,
      content: 'Giờ nhận phòng theo hồ sơ khách sạn đã duyệt: 14:00.',
      isAiGenerated: true,
    });
    const sentDraft = await prisma.hotelAiSupportDraft.findUniqueOrThrow({
      where: { sourceMessageId: question.id },
    });
    expect(sentDraft).toMatchObject({
      status: 'SENT',
      sourceVersion: 1,
      sentMessageId: guestMessages[1].id,
    });
    await expect(
      support.sendDraft(ownerA, sentDraft.id, 'Lặp lại'),
    ).rejects.toThrow();
    await support.processMessage(question.id);
    expect(await chat.listMessages(conversationId, guest)).toHaveLength(2);
    expect(
      await prisma.hotelAiSupportDraft.count({ where: { conversationId } }),
    ).toBe(1);

    const privateQuestion = await chat.sendMessage(
      conversationId,
      guest,
      'Booking của tôi hoàn tiền chưa?',
      `ai12-${randomUUID()}`,
    );
    await support.processMessage(privateQuestion.id);
    const handoff = await support.ownerDrafts(ownerA, conversationId);
    expect(handoff).toMatchObject([{ status: 'HANDOFF', answer: null }]);
    expect(await chat.listMessages(conversationId, guest)).toHaveLength(3);
    expect(
      (
        await prisma.conversation.findUniqueOrThrow({
          where: { id: conversationId },
        })
      ).aiAwaitingOwner,
    ).toBe(true);
    const ownerReply = await support.sendDraft(
      ownerA,
      handoff[0].id,
      'Tôi sẽ kiểm tra và phản hồi cho bạn.',
    );
    expect(ownerReply).toMatchObject({
      senderId: ownerA,
      isAiGenerated: false,
    });
    expect(await chat.listMessages(conversationId, guest)).toHaveLength(4);
    expect(
      (
        await prisma.conversation.findUniqueOrThrow({
          where: { id: conversationId },
        })
      ).aiAwaitingOwner,
    ).toBe(false);
    expect(complete).toHaveBeenCalledTimes(3);
    await expect(
      chat.listMessages(conversationId, ownerB),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('uses the newly approved version and refuses stale proposed answers', async () => {
    await prisma.hotel.update({
      where: { id: hotelA },
      data: { profileVersion: 2 },
    });
    await prisma.hotelSubmission.create({
      data: {
        hotelId: hotelA,
        ownerId: ownerA,
        version: 2,
        status: HotelSubmissionStatus.APPROVED,
        snapshot: { name: hotelA, checkInTime: '15:00' },
      },
    });
    expect(
      await support.preview(ownerA, hotelA, 'Mấy giờ nhận phòng?'),
    ).toMatchObject({
      status: 'DRAFT',
      answer: 'Thông tin khách sạn: 15:00',
      sourceVersion: 2,
    });
  });
});
