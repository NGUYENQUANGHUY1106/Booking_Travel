import { NotFoundException } from '@nestjs/common';
import { HotelStatus, HotelSubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AssistantProvider } from '../ai/assistant-provider';
import { HotelAiSupportService } from './hotel-ai-support.service';

describe('HotelAiSupportService', () => {
  const hotelFindFirst = jest.fn();
  const submissionFindFirst = jest.fn();
  const configFindUnique = jest.fn();
  const messageFindUnique = jest.fn();
  const draftCreate = jest.fn();
  const draftFindMany = jest.fn();
  const conversationFindFirst = jest.fn();
  const providerComplete = jest.fn();
  const providerConfigured = jest.fn(() => true);
  const providerReady = jest.fn<Promise<boolean>, []>();
  const prisma = {
    hotel: { findFirst: hotelFindFirst },
    hotelSubmission: { findFirst: submissionFindFirst },
    hotelAiSupportConfig: { findUnique: configFindUnique },
    hotelAiSupportDraft: { create: draftCreate, findMany: draftFindMany },
    message: { findUnique: messageFindUnique },
    conversation: { findFirst: conversationFindFirst },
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
      Promise.resolve({ id: where.id, name: where.id, profileVersion: 3 }),
    );
    submissionFindFirst.mockResolvedValue({
      id: 'submission-hotel-a-v3',
      snapshot: {
        checkInTime: '14:00',
        checkOutTime: '11:00',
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
          version: 3,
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

  it('scopes the owner draft inbox by the current hotel owner', async () => {
    conversationFindFirst.mockResolvedValue(null);
    await expect(
      service.ownerDrafts('owner-b', 'conv-a'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(draftFindMany).not.toHaveBeenCalled();
  });
});
