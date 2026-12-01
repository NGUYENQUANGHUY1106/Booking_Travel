import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HotelStatus, Prisma } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateConversationDto } from './dto/create-conversation.dto';

const CONVERSATION_SELECT = {
  id: true,
  userId: true,
  ownerId: true,
  hotelId: true,
  createdAt: true,
  updatedAt: true,
  aiAwaitingOwner: true,
  aiHandoffReason: true,
  aiHandoffAt: true,
  hotel: {
    select: {
      id: true,
      name: true,
      coverImageUrl: true,
      ownerId: true,
      owner: { select: { id: true, fullName: true, avatarUrl: true } },
    },
  },
  user: { select: { id: true, fullName: true, avatarUrl: true } },
  owner: { select: { id: true, fullName: true, avatarUrl: true } },
} as const;

const MESSAGE_SELECT = {
  id: true,
  conversationId: true,
  senderId: true,
  isAiGenerated: true,
  content: true,
  createdAt: true,
  readAt: true,
  sender: { select: { id: true, fullName: true, avatarUrl: true } },
} as const;

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateConversationDto) {
    const hotel = await this.prisma.hotel.findFirst({
      where: {
        id: input.hotelId,
        deletedAt: null,
        status: HotelStatus.APPROVED,
        isVisible: true,
      },
      select: { id: true, ownerId: true },
    });
    if (!hotel) {
      throw new NotFoundException(
        'Khách sạn không tồn tại hoặc chưa được công khai.',
      );
    }

    return this.prisma.conversation.upsert({
      where: { userId_hotelId: { userId, hotelId: hotel.id } },
      create: { userId, ownerId: hotel.ownerId, hotelId: hotel.id },
      update: { ownerId: hotel.ownerId },
      select: CONVERSATION_SELECT,
    });
  }

  async get(id: string, user: AuthenticatedUser) {
    const conversation = await this.prisma.conversation.findUnique({
      where: {
        id,
        OR: [
          { userId: user.id },
          { hotel: { ownerId: user.id, deletedAt: null } },
        ],
      },
      select: CONVERSATION_SELECT,
    });
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện.');
    }
    if (
      conversation.userId !== user.id &&
      conversation.hotel.ownerId !== user.id
    ) {
      throw new ForbiddenException('Bạn không thuộc cuộc trò chuyện này.');
    }

    return {
      ...conversation,
      ownerId: conversation.hotel.ownerId,
      owner: conversation.hotel.owner,
    };
  }

  async listConversations(
    userId: string,
    pageText?: string,
    limitText?: string,
  ) {
    const page = pageText === undefined ? 1 : Number(pageText);
    const limit = limitText === undefined ? 20 : Number(limitText);
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      throw new BadRequestException('Tham số phân trang không hợp lệ.');
    }
    const conversations = await this.prisma.conversation.findMany({
      where: {
        OR: [{ userId }, { hotel: { ownerId: userId, deletedAt: null } }],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        ...CONVERSATION_SELECT,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: MESSAGE_SELECT,
        },
        _count: {
          select: {
            messages: { where: { senderId: { not: userId }, readAt: null } },
          },
        },
      },
    });

    return conversations.map(({ messages, _count, ...conversation }) => ({
      ...conversation,
      ownerId: conversation.hotel.ownerId,
      owner: conversation.hotel.owner,
      lastMessage: messages[0] ?? null,
      unreadCount: _count.messages,
    }));
  }

  async assertParticipant(id: string, userId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id,
        OR: [{ userId }, { hotel: { ownerId: userId, deletedAt: null } }],
      },
      select: { id: true },
    });
    if (!conversation) {
      throw new ForbiddenException('Bạn không thuộc cuộc trò chuyện này.');
    }

    return conversation;
  }

  async listMessages(conversationId: string, userId: string) {
    await this.assertParticipant(conversationId, userId);
    const messages = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: MESSAGE_SELECT,
    });

    return messages.reverse();
  }

  async sendMessage(
    conversationId: string,
    senderId: string,
    content: string,
    requestId?: string,
  ) {
    await this.assertParticipant(conversationId, senderId);
    const normalizedContent = content.trim();
    if (!normalizedContent || normalizedContent.length > 2000) {
      throw new BadRequestException('Nội dung tin nhắn không hợp lệ.');
    }

    if (requestId && !/^[a-zA-Z0-9-]{8,80}$/.test(requestId))
      throw new BadRequestException('Mã yêu cầu không hợp lệ.');
    const existing = requestId
      ? await this.prisma.message.findUnique({
          where: { clientRequestId: requestId },
          select: MESSAGE_SELECT,
        })
      : null;
    if (existing) {
      if (
        existing.conversationId !== conversationId ||
        existing.senderId !== senderId ||
        existing.content !== normalizedContent
      )
        throw new ForbiddenException('Mã yêu cầu đã được dùng.');
      return existing;
    }
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { hotel: { select: { ownerId: true } } },
    });
    try {
      return await this.prisma.$transaction(async (tx) => {
        const message = await tx.message.create({
          data: {
            conversationId,
            senderId,
            content: normalizedContent,
            clientRequestId: requestId,
          },
          select: MESSAGE_SELECT,
        });
        const isOwner = conversation?.hotel.ownerId === senderId;
        await tx.conversation.update({
          where: { id: conversationId },
          data: {
            updatedAt: new Date(),
            ...(isOwner
              ? {
                  aiAwaitingOwner: false,
                  aiHandoffReason: null,
                  aiHandoffAt: null,
                }
              : {}),
          },
        });
        if (isOwner)
          await tx.hotelAiSupportDraft.updateMany({
            where: { conversationId, status: { in: ['PENDING', 'HANDOFF'] } },
            data: {
              status: 'DISMISSED',
              decidedById: senderId,
              decidedAt: new Date(),
            },
          });
        return message;
      });
    } catch (error) {
      if (
        requestId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const repeated = await this.prisma.message.findUnique({
          where: { clientRequestId: requestId },
          select: MESSAGE_SELECT,
        });
        if (
          repeated?.conversationId === conversationId &&
          repeated.senderId === senderId &&
          repeated.content === normalizedContent
        )
          return repeated;
      }
      throw error;
    }
  }

  async markRead(conversationId: string, readerId: string) {
    await this.assertParticipant(conversationId, readerId);
    const readAt = new Date();
    const result = await this.prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: readerId },
        readAt: null,
        createdAt: { lte: readAt },
      },
      data: { readAt },
    });

    return { conversationId, readerId, readAt, count: result.count };
  }
}
