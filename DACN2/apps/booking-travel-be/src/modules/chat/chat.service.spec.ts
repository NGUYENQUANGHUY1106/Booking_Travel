import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { HotelStatus, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { ChatService } from './chat.service';

describe('ChatService', () => {
  const hotelFindFirst = jest.fn();
  const conversationUpsert = jest.fn();
  const conversationFindUnique = jest.fn();
  const conversationFindFirst = jest.fn();
  const conversationFindMany = jest.fn();
  const conversationUpdate = jest.fn();
  const messageFindMany = jest.fn();
  const messageFindUnique = jest.fn();
  const messageCreate = jest.fn();
  const messageUpdateMany = jest.fn();
  const transaction = jest.fn(
    (
      queries: Promise<unknown>[] | ((tx: PrismaService) => Promise<unknown>),
    ) =>
      typeof queries === 'function' ? queries(prisma) : Promise.all(queries),
  );
  const prisma = {
    hotel: { findFirst: hotelFindFirst },
    conversation: {
      upsert: conversationUpsert,
      findUnique: conversationFindUnique,
      findFirst: conversationFindFirst,
      findMany: conversationFindMany,
      update: conversationUpdate,
    },
    message: {
      findMany: messageFindMany,
      findUnique: messageFindUnique,
      create: messageCreate,
      updateMany: messageUpdateMany,
    },
    $transaction: transaction,
  } as unknown as PrismaService;
  const service = new ChatService(prisma);
  const user: AuthenticatedUser = {
    id: 'user-1',
    role: UserRole.USER,
    permissions: [],
  };

  beforeEach(() => jest.clearAllMocks());

  it('creates or reuses one conversation for the user and hotel', async () => {
    hotelFindFirst.mockResolvedValue({ id: 'hotel-1', ownerId: 'owner-1' });
    conversationUpsert.mockResolvedValue({ id: 'conversation-1' });

    await expect(
      service.create(user.id, { hotelId: 'hotel-1' }),
    ).resolves.toEqual({ id: 'conversation-1' });
    expect(hotelFindFirst).toHaveBeenCalledWith({
      where: {
        id: 'hotel-1',
        deletedAt: null,
        status: HotelStatus.APPROVED,
        isVisible: true,
      },
      select: { id: true, ownerId: true },
    });
    expect(conversationUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_hotelId: { userId: user.id, hotelId: 'hotel-1' },
        },
        create: {
          userId: user.id,
          ownerId: 'owner-1',
          hotelId: 'hotel-1',
        },
      }),
    );
  });

  it('rejects a hotel that is unavailable to travelers', async () => {
    hotelFindFirst.mockResolvedValue(null);

    await expect(
      service.create(user.id, { hotelId: 'hotel-hidden' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(conversationUpsert).not.toHaveBeenCalled();
  });

  it('does not open a conversation with the account that owns the hotel', async () => {
    hotelFindFirst.mockResolvedValue({ id: 'hotel-1', ownerId: user.id });
    await expect(
      service.create(user.id, { hotelId: 'hotel-1' }),
    ).rejects.toMatchObject({ status: 400 });
    expect(conversationUpsert).not.toHaveBeenCalled();
  });

  it('prevents an unrelated account from reading a conversation', async () => {
    conversationFindUnique.mockResolvedValue({
      id: 'conversation-1',
      userId: 'user-1',
      ownerId: 'owner-1',
      hotel: { ownerId: 'owner-1' },
    });

    await expect(
      service.get('conversation-1', { ...user, id: 'user-2' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns the latest messages in chronological order', async () => {
    conversationFindFirst.mockResolvedValue({ id: 'conversation-1' });
    messageFindMany.mockResolvedValue([
      { id: 'message-2', content: 'Hai' },
      { id: 'message-1', content: 'Một' },
    ]);

    await expect(
      service.listMessages('conversation-1', user.id),
    ).resolves.toEqual([
      { id: 'message-1', content: 'Một' },
      { id: 'message-2', content: 'Hai' },
    ]);
    expect(messageFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversationId: 'conversation-1' },
        take: 100,
      }),
    );
  });

  it('persists a trimmed message only for a participant', async () => {
    conversationFindFirst.mockResolvedValue({ id: 'conversation-1' });
    conversationFindUnique.mockResolvedValue({ hotel: { ownerId: 'owner-1' } });
    messageCreate.mockResolvedValue({ id: 'message-1', content: 'Xin chào' });
    conversationUpdate.mockResolvedValue({ id: 'conversation-1' });

    await expect(
      service.sendMessage('conversation-1', user.id, '  Xin chào  '),
    ).resolves.toEqual({ id: 'message-1', content: 'Xin chào' });
    const calls = messageCreate.mock.calls as unknown[][];
    const createInput = calls[0]?.[0];
    expect(createInput).toMatchObject({
      data: {
        conversationId: 'conversation-1',
        senderId: user.id,
        content: 'Xin chào',
      },
    });
  });

  it('reuses the same message when a socket retries its request', async () => {
    conversationFindFirst.mockResolvedValue({ id: 'conversation-1' });
    messageFindUnique.mockResolvedValue({
      id: 'message-1',
      conversationId: 'conversation-1',
      senderId: user.id,
      content: 'Xin chào',
    });
    await expect(
      service.sendMessage(
        'conversation-1',
        user.id,
        'Xin chào',
        'request-12345',
      ),
    ).resolves.toMatchObject({ id: 'message-1' });
    expect(messageCreate).not.toHaveBeenCalled();
  });

  it('prevents an unrelated account from sending a message', async () => {
    conversationFindFirst.mockResolvedValue(null);

    await expect(
      service.sendMessage('conversation-1', 'user-2', 'Xin chào'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(messageCreate).not.toHaveBeenCalled();
  });

  it('checks the hotel current owner when authorizing a conversation', async () => {
    conversationFindFirst.mockResolvedValue(null);
    await expect(
      service.assertParticipant('conversation-1', 'former-owner'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(conversationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'conversation-1',
          OR: [
            { userId: 'former-owner' },
            { hotel: { ownerId: 'former-owner', deletedAt: null } },
          ],
        },
      }),
    );
  });

  it('lists conversations with the last message and unread count', async () => {
    conversationFindMany.mockResolvedValue([
      {
        id: 'conversation-1',
        hotel: { ownerId: 'owner-1', owner: { id: 'owner-1' } },
        messages: [{ id: 'message-1', content: 'Xin chào' }],
        _count: { messages: 2 },
      },
    ]);

    await expect(service.listConversations(user.id)).resolves.toEqual([
      {
        id: 'conversation-1',
        ownerId: 'owner-1',
        owner: { id: 'owner-1' },
        hotel: { ownerId: 'owner-1', owner: { id: 'owner-1' } },
        lastMessage: { id: 'message-1', content: 'Xin chào' },
        unreadCount: 2,
      },
    ]);
    expect(conversationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { userId: user.id },
            { hotel: { ownerId: user.id, deletedAt: null } },
          ],
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      }),
    );
  });

  it('marks only received messages up to the current time as read', async () => {
    conversationFindFirst.mockResolvedValue({ id: 'conversation-1' });
    messageUpdateMany.mockResolvedValue({ count: 2 });

    const result = await service.markRead('conversation-1', user.id);

    expect(result).toEqual(
      expect.objectContaining({
        conversationId: 'conversation-1',
        readerId: user.id,
        count: 2,
      }),
    );
    expect(messageUpdateMany).toHaveBeenCalledWith({
      where: {
        conversationId: 'conversation-1',
        senderId: { not: user.id },
        readAt: null,
        createdAt: { lte: result.readAt },
      },
      data: { readAt: result.readAt },
    });
  });
});
