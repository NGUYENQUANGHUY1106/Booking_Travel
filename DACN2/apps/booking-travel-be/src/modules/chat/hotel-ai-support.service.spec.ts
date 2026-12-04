import { NotFoundException } from '@nestjs/common';
import {
  HotelAiDraftStatus,
  HotelStatus,
  HotelSubmissionStatus,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AssistantProvider } from '../ai/assistant-provider';
import { HotelAiSupportService } from './hotel-ai-support.service';

describe('HotelAiSupportService', () => {
  const hotelFindFirst = jest.fn();
  const submissionFindFirst = jest.fn();
  const configFindUnique = jest.fn();
  const messageFindUnique = jest.fn();
  const messageCreate = jest.fn<
    Promise<{ id: string; conversationId: string }>,
    [unknown]
  >();
  const draftCreate = jest.fn();
  const draftFindFirst = jest.fn();
  const draftCount = jest.fn();
  const draftUpdate = jest.fn<Promise<void>, [unknown]>().mockResolvedValue();
  const draftUpdateMany = jest.fn<Promise<{ count: number }>, [unknown]>();
  const conversationUpdate = jest
    .fn<Promise<void>, [unknown]>()
    .mockResolvedValue();
  const auditCreate = jest.fn();
  const draftFindMany = jest.fn();
  const conversationFindFirst = jest.fn();
  const providerComplete = jest.fn();
  const providerConfigured = jest.fn(() => true);
  const providerReady = jest.fn<Promise<boolean>, []>();
  const prisma = {
    hotel: { findFirst: hotelFindFirst },
    hotelSubmission: { findFirst: submissionFindFirst },
    hotelAiSupportConfig: { findUnique: configFindUnique },
    hotelAiSupportDraft: {
      create: draftCreate,
      findFirst: draftFindFirst,
      count: draftCount,
      update: draftUpdate,
      updateMany: draftUpdateMany,
      findMany: draftFindMany,
    },
    message: { findUnique: messageFindUnique, create: messageCreate },
    conversation: {
      findFirst: conversationFindFirst,
      update: conversationUpdate,
    },
    hotelAiSupportAudit: { create: auditCreate },
    $transaction: (callback: (tx: unknown) => unknown) => callback(prisma),
  } as unknown as PrismaService;
  const provider = {
    configured: providerConfigured,
    ready: providerReady,
    complete: providerComplete,
  } as unknown as AssistantProvider;
  const service = new HotelAiSupportService(prisma, provider);

  beforeEach(() => {
    jest.resetAllMocks();
    providerConfigured.mockReturnValue(true);
    providerReady.mockResolvedValue(true);
    hotelFindFirst.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve({
        id: where.id,
        ownerId: 'owner-a',
        name: where.id,
        profileVersion: 3,
      }),
    );
    submissionFindFirst.mockResolvedValue({
      id: 'submission-hotel-a-v3',
      version: 3,
      snapshot: {
        name: 'Khách sạn A',
        checkInTime: '14:00',
        checkOutTime: '11:00',
        contactPhone: '0901234567',
        amenities: [{ name: 'Wi-Fi' }],
        rooms: [{ name: 'Standard Hướng sông', basePrice: '2000000' }],
        policy: {
          cancellationPolicy: 'Hủy trước 2 ngày',
          houseRules: 'Không hút thuốc trong phòng',
        },
      },
    });
    providerComplete.mockResolvedValue({
      answer: 'Khách sạn nhận phòng lúc 14:00.',
      model: 'test',
      provider: 'test',
    });
    draftCount.mockResolvedValue(0);
    messageCreate.mockResolvedValue({
      id: 'ai-msg-1',
      conversationId: 'conv-a',
    });
    draftUpdateMany.mockResolvedValue({ count: 1 });
  });

  it('only offers the enable action when the configured model is running', async () => {
    configFindUnique.mockResolvedValue(null);
    await expect(service.setup('owner-a', 'hotel-a')).resolves.toMatchObject({
      enabled: false,
      available: true,
      sourceVersion: 3,
    });

    providerReady.mockResolvedValue(false);
    await expect(service.setup('owner-a', 'hotel-a')).resolves.toMatchObject({
      enabled: false,
      available: false,
    });
  });

  it('uses the latest approved snapshot after newer owner edits', async () => {
    hotelFindFirst.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve({
        id: where.id,
        name: 'Tên đang sửa',
        profileVersion: 5,
      }),
    );
    configFindUnique.mockResolvedValue(null);

    await expect(service.setup('owner-a', 'hotel-a')).resolves.toMatchObject({
      available: true,
      sourceVersion: 3,
      officialInformation: { name: 'Khách sạn A' },
    });
    expect(submissionFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          hotelId: 'hotel-a',
          version: { lte: 5 },
          status: HotelSubmissionStatus.APPROVED,
        },
        orderBy: { version: 'desc' },
      }),
    );
  });

  it('uses only the current approved snapshot and includes its version in the answer source', async () => {
    const result = await service.preview(
      'owner-a',
      'hotel-a',
      'Mấy giờ nhận phòng?',
    );
    expect(result).toMatchObject({
      status: 'DRAFT',
      sourceVersion: 3,
      sourceRefs: [
        {
          hotelId: 'hotel-a',
          recordId: 'submission-hotel-a-v3',
          sourceType: 'checkInTime',
          version: 3,
        },
      ],
    });
    expect(providerComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        groundedFacts: ['checkInTime: 14:00'],
        history: [],
      }),
    );
    expect(submissionFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          hotelId: 'hotel-a',
          version: { lte: 3 },
          status: HotelSubmissionStatus.APPROVED,
        },
      }),
    );
    const calls = hotelFindFirst.mock.calls as unknown[][];
    const hotelQuery = calls[1]?.[0];
    expect(hotelQuery).toMatchObject({
      where: { id: 'hotel-a', status: HotelStatus.APPROVED },
    });
  });

  it('offers a grounded draft when the model times out', async () => {
    providerComplete.mockRejectedValueOnce(new Error('timeout'));

    await expect(
      service.preview('owner-a', 'hotel-a', 'Mấy giờ nhận phòng?'),
    ).resolves.toMatchObject({
      status: 'DRAFT',
      answer: 'Giờ nhận phòng theo hồ sơ khách sạn đã duyệt: 14:00.',
      sourceRefs: [{ sourceType: 'checkInTime', version: 3 }],
    });
  });

  it('answers public contact and combined check-in/check-out from the approved profile', async () => {
    await expect(
      service.preview('owner-a', 'hotel-a', 'Số điện thoại khách sạn là gì?'),
    ).resolves.toMatchObject({
      status: 'DRAFT',
      sourceRefs: [{ sourceType: 'contact' }],
    });
    expect(providerComplete).toHaveBeenCalledWith(
      expect.objectContaining({ groundedFacts: ['contact: 0901234567'] }),
    );

    await expect(
      service.preview('owner-a', 'hotel-a', 'Giờ nhận phòng và trả phòng?'),
    ).resolves.toMatchObject({
      status: 'DRAFT',
      sourceRefs: [{ sourceType: 'checkInOutTime' }],
    });
  });

  it('hands off questions outside hotel information even if they mention an amenity', async () => {
    await expect(
      service.preview('owner-a', 'hotel-a', 'Thời tiết hôm nay và Wi-Fi?'),
    ).resolves.toMatchObject({ status: 'HANDOFF', intent: 'OUT_OF_SCOPE' });
    expect(providerComplete).not.toHaveBeenCalled();
  });

  it('uses approved house rules for public stay guidance', async () => {
    const result = await service.preview(
      'owner-a',
      'hotel-a',
      'Nội quy lưu trú là gì?',
    );
    expect(result).toMatchObject({
      status: 'DRAFT',
      sourceRefs: [{ sourceType: 'houseRules', version: 3 }],
    });
    expect(providerComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        groundedFacts: ['houseRules: Không hút thuốc trong phòng'],
      }),
    );
  });

  it('lists approved room types without sending price data to the provider', async () => {
    const result = await service.preview(
      'owner-a',
      'hotel-a',
      'Có các loại phòng nào?',
    );
    expect(result).toMatchObject({
      status: 'DRAFT',
      sourceRefs: [{ sourceType: 'roomTypes', version: 3 }],
    });
    expect(providerComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        groundedFacts: ['roomTypes: Standard Hướng sông'],
      }),
    );
  });

  it('does not send private booking or refund data to the model', async () => {
    const result = await service.preview(
      'owner-a',
      'hotel-a',
      'Booking của tôi hoàn tiền chưa?',
    );
    expect(result).toMatchObject({
      status: 'HANDOFF',
      intent: 'PRIVATE_OR_DYNAMIC',
    });
    expect(providerComplete).not.toHaveBeenCalled();
  });

  it('does not use a stale or unavailable hotel snapshot', async () => {
    submissionFindFirst.mockResolvedValueOnce(null);
    await expect(
      service.preview('owner-a', 'hotel-a', 'Mấy giờ nhận phòng?'),
    ).resolves.toMatchObject({ status: 'HANDOFF' });
    expect(providerComplete).not.toHaveBeenCalled();
  });

  it('rejects another owner before loading hotel knowledge', async () => {
    hotelFindFirst.mockResolvedValueOnce(null);
    await expect(
      service.preview('owner-b', 'hotel-a', 'Mấy giờ nhận phòng?'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(submissionFindFirst).not.toHaveBeenCalled();
  });

  it('does not draft for another participant or for a disabled hotel', async () => {
    messageFindUnique.mockResolvedValue({
      id: 'msg-1',
      senderId: 'owner-a',
      content: 'Mấy giờ nhận phòng?',
      conversation: {
        id: 'conv-1',
        userId: 'guest-a',
        hotelId: 'hotel-a',
        aiAwaitingOwner: false,
      },
    });
    await service.processMessage('msg-1');
    expect(draftCreate).not.toHaveBeenCalled();
    messageFindUnique.mockResolvedValue({
      id: 'msg-1',
      senderId: 'guest-a',
      content: 'Mấy giờ nhận phòng?',
      conversation: {
        id: 'conv-1',
        userId: 'guest-a',
        hotelId: 'hotel-a',
        aiAwaitingOwner: false,
      },
    });
    configFindUnique.mockResolvedValue({ enabled: false });
    await service.processMessage('msg-1');
    expect(draftCreate).not.toHaveBeenCalled();
  });

  it('sends a labeled, grounded answer for a public question when the model is unavailable', async () => {
    messageFindUnique.mockResolvedValue({
      id: 'msg-public',
      senderId: 'guest-a',
      content: 'Mấy giờ nhận phòng?',
      conversation: {
        id: 'conv-a',
        userId: 'guest-a',
        hotelId: 'hotel-a',
        aiAwaitingOwner: false,
      },
    });
    configFindUnique.mockResolvedValue({ enabled: true });
    providerComplete.mockRejectedValueOnce(new Error('provider unavailable'));

    await expect(service.processMessage('msg-public')).resolves.toMatchObject({
      id: 'ai-msg-1',
    });

    expect(draftUpdate.mock.calls[0]?.[0]).toMatchObject({
      data: {
        status: HotelAiDraftStatus.SENT,
        answer: 'Giờ nhận phòng theo hồ sơ khách sạn đã duyệt: 14:00.',
        sourceVersion: 3,
        sentMessageId: 'ai-msg-1',
      },
    });
    expect(messageCreate.mock.calls[0]?.[0]).toMatchObject({
      data: {
        senderId: 'owner-a',
        isAiGenerated: true,
        content: 'Giờ nhận phòng theo hồ sơ khách sạn đã duyệt: 14:00.',
      },
    });
    expect(conversationUpdate).toHaveBeenCalledTimes(1);
  });

  it('keeps questions outside the approved hotel profile for the owner', async () => {
    messageFindUnique.mockResolvedValue({
      id: 'msg-outside',
      senderId: 'guest-a',
      content: 'Thời tiết hôm nay và Wi-Fi?',
      conversation: {
        id: 'conv-a',
        userId: 'guest-a',
        hotelId: 'hotel-a',
        aiAwaitingOwner: false,
      },
    });
    configFindUnique.mockResolvedValue({ enabled: true });

    await expect(
      service.processMessage('msg-outside'),
    ).resolves.toBeUndefined();

    expect(messageCreate).not.toHaveBeenCalled();
    expect(draftUpdate.mock.calls[0]?.[0]).toMatchObject({
      data: {
        status: HotelAiDraftStatus.HANDOFF,
        intent: 'OUT_OF_SCOPE',
      },
    });
    expect(conversationUpdate.mock.calls[0]?.[0]).toMatchObject({
      data: { aiAwaitingOwner: true },
    });
  });

  it('lets the owning hotel retry a previous handoff after provider recovery', async () => {
    draftFindFirst.mockResolvedValue({
      id: 'draft-a',
      conversationId: 'conv-a',
      conversation: { hotelId: 'hotel-a' },
      sourceMessage: { content: 'Mấy giờ nhận phòng?' },
    });
    configFindUnique.mockResolvedValue({ enabled: true });
    providerComplete.mockRejectedValueOnce(new Error('provider unavailable'));

    await expect(service.retryDraft('owner-a', 'draft-a')).resolves.toEqual({
      conversationId: 'conv-a',
      status: 'DRAFT',
    });
    expect(draftFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'draft-a',
          status: HotelAiDraftStatus.HANDOFF,
          conversation: { hotel: { ownerId: 'owner-a', deletedAt: null } },
        },
      }),
    );
    expect(draftUpdateMany.mock.calls[0]?.[0]).toMatchObject({
      data: {
        status: HotelAiDraftStatus.PENDING,
        answer: 'Giờ nhận phòng theo hồ sơ khách sạn đã duyệt: 14:00.',
      },
    });
  });

  it('scopes the owner draft inbox by the current hotel owner', async () => {
    conversationFindFirst.mockResolvedValue(null);
    await expect(
      service.ownerDrafts('owner-b', 'conv-a'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(draftFindMany).not.toHaveBeenCalled();
  });
});
