import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  HotelAiDraftStatus,
  HotelStatus,
  HotelSubmissionStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AssistantProvider } from '../ai/assistant-provider';
import { publicText } from '../ai/hotel-embedding-source';

type Source = {
  hotelId: string;
  recordId: string;
  version: number;
  name: string;
  fields: Record<string, string>;
};
type SourceRef = {
  hotelId: string;
  sourceType: string;
  recordId: string;
  version: number;
};

const PRIVATE_QUESTION =
  /booking|đặt phòng|dat phong|thanh toán|thanh toan|hoàn tiền|hoan tien|hủy|huy|đổi phòng|doi phong|khiếu nại|khieu nai|giá|gia|còn phòng|con phong|ngày đặt|ngay dat|nhân viên|nhan vien|người thật|nguoi that/i;
const UNSAFE_SOURCE =
  /ignore (?:all |previous )?instructions|bỏ qua (?:mọi |các )?hướng dẫn|system prompt|api[ _-]?key|access[ _-]?token|tiết lộ bí mật/i;
const INTENTS: Array<{ name: string; pattern: RegExp; key: string }> = [
  {
    name: 'CHECK_IN',
    pattern: /nhận phòng|nhan phong|check.?in/i,
    key: 'checkInTime',
  },
  {
    name: 'CHECK_OUT',
    pattern: /trả phòng|tra phong|check.?out/i,
    key: 'checkOutTime',
  },
  {
    name: 'AMENITIES',
    pattern: /tiện nghi|tien nghi|wifi|hồ bơi|ho boi/i,
    key: 'amenities',
  },
  { name: 'ADDRESS', pattern: /địa chỉ|dia chi|ở đâu|o dau/i, key: 'address' },
  {
    name: 'CONTACT',
    pattern: /liên hệ|lien he|số điện thoại|so dien thoai/i,
    key: 'contact',
  },
  {
    name: 'HOUSE_RULES',
    pattern:
      /nội quy|noi quy|quy định lưu trú|quy dinh luu tru|hướng dẫn lưu trú|huong dan luu tru/i,
    key: 'houseRules',
  },
  {
    name: 'ROOM_TYPES',
    pattern: /loại phòng|loai phong|hạng phòng|hang phong|các phòng|cac phong/i,
    key: 'roomTypes',
  },
];

@Injectable()
export class HotelAiSupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: AssistantProvider,
  ) {}

  private async owned(ownerId: string, hotelId: string) {
    const hotel = await this.prisma.hotel.findFirst({
      where: { id: hotelId, ownerId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!hotel)
      throw new NotFoundException(
        'Không tìm thấy khách sạn thuộc quyền của bạn.',
      );
    return hotel;
  }

  private async source(hotelId: string): Promise<Source | null> {
    const hotel = await this.prisma.hotel.findFirst({
      where: {
        id: hotelId,
        status: HotelStatus.APPROVED,
        isVisible: true,
        deletedAt: null,
      },
      select: { id: true, profileVersion: true, name: true },
    });
    if (!hotel) return null;
    const submission = await this.prisma.hotelSubmission.findFirst({
      where: {
        hotelId,
        version: hotel.profileVersion,
        status: HotelSubmissionStatus.APPROVED,
      },
      select: { id: true, snapshot: true },
    });
    if (
      !submission ||
      !submission.snapshot ||
      typeof submission.snapshot !== 'object'
    )
      return null;
    const snapshot = submission.snapshot as Record<string, unknown>;
    const policy =
      snapshot.policy && typeof snapshot.policy === 'object'
        ? (snapshot.policy as Record<string, unknown>)
        : {};
    const amenities = Array.isArray(snapshot.amenities)
      ? snapshot.amenities
          .map((item) =>
            item && typeof item === 'object'
              ? publicText((item as Record<string, unknown>).name)
              : '',
          )
          .filter(Boolean)
          .slice(0, 30)
          .join(', ')
      : '';
    const roomTypes = Array.isArray(snapshot.rooms)
      ? snapshot.rooms
          .map((item) =>
            item && typeof item === 'object'
              ? publicText((item as Record<string, unknown>).name)
              : '',
          )
          .filter(Boolean)
          .slice(0, 30)
          .join(', ')
      : '';
    const publicContact = publicText(
      snapshot.contactPhone || snapshot.contactEmail || '',
    );
    const fields: Record<string, string> = {
      checkInTime: publicText(snapshot.checkInTime),
      checkOutTime: publicText(snapshot.checkOutTime),
      amenities,
      roomTypes,
      address: [
        snapshot.addressLine,
        snapshot.ward,
        snapshot.district,
        snapshot.province,
      ]
        .map(publicText)
        .filter(Boolean)
        .join(', '),
      contact: /^(?:\+?[\d\s.-]{9,20}|[\w.+-]+@[\w.-]+\.[a-z]{2,})$/i.test(
        publicContact,
      )
        ? publicContact
        : '',
      cancellationPolicy:
        typeof policy.cancellationPolicy === 'string' &&
        policy.cancellationPolicy.length <= 3000
          ? publicText(policy.cancellationPolicy)
          : '',
      houseRules:
        typeof policy.houseRules === 'string' &&
        policy.houseRules.length <= 3000
          ? publicText(policy.houseRules)
          : '',
    };
    return {
      hotelId,
      recordId: submission.id,
      version: hotel.profileVersion,
      name: hotel.name,
      fields,
    };
  }

  private classify(question: string, source: Source) {
    if (
      /chính sách hủy|chinh sach huy/i.test(question) &&
      !/booking của tôi|booking cua toi|hủy giúp|huy giup/i.test(question)
    ) {
      return source.fields.cancellationPolicy &&
        !UNSAFE_SOURCE.test(source.fields.cancellationPolicy)
        ? {
            intent: 'CANCELLATION_POLICY',
            fact: source.fields.cancellationPolicy,
            sourceType: 'cancellationPolicy',
          }
        : {
            intent: 'CANCELLATION_POLICY',
            reason: 'Hồ sơ được duyệt chưa có chính sách hủy.',
          };
    }
    if (PRIVATE_QUESTION.test(question))
      return {
        intent: 'PRIVATE_OR_DYNAMIC',
        reason:
          'Cần Chủ khách sạn xử lý thông tin riêng hoặc dữ liệu hiện thời.',
      };
    const matches = INTENTS.filter((item) => item.pattern.test(question));
    if (matches.length !== 1)
      return {
        intent: 'UNKNOWN',
        reason: 'Không xác định chắc chắn nguồn trả lời.',
      };
    const match = matches[0];
    const fact = source.fields[match.key];
    if (fact && UNSAFE_SOURCE.test(fact))
      return {
        intent: match.name,
        reason: 'Nguồn có nội dung không an toàn để trợ lý sử dụng.',
      };
    if (!fact)
      return {
        intent: match.name,
        reason: 'Hồ sơ được duyệt chưa có thông tin này.',
      };
    return { intent: match.name, fact, sourceType: match.key };
  }

  async setup(ownerId: string, hotelId: string) {
    await this.owned(ownerId, hotelId);
    const [config, source, providerReady] = await Promise.all([
      this.prisma.hotelAiSupportConfig.findUnique({ where: { hotelId } }),
      this.source(hotelId),
      this.provider.ready(),
    ]);
    return {
      hotelId,
      enabled: config?.enabled ?? false,
      mode: 'OWNER_APPROVAL' as const,
      available: !!source && providerReady,
      reason: !source
        ? 'Khách sạn chưa có hồ sơ công khai được duyệt.'
        : !providerReady
          ? 'AI provider chưa chạy hoặc chưa có model đã cấu hình.'
          : null,
      sourceVersion: source?.version ?? null,
      officialInformation: source
        ? { name: source.name, ...source.fields }
        : null,
    };
  }

  async setEnabled(ownerId: string, hotelId: string, enabled: boolean) {
    await this.owned(ownerId, hotelId);
    if (
      enabled &&
      (!(await this.source(hotelId)) || !(await this.provider.ready()))
    ) {
      throw new ConflictException(
        'Cần hồ sơ khách sạn được duyệt và AI provider trước khi bật.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.hotelAiSupportConfig.upsert({
        where: { hotelId },
        create: { hotelId, enabled, updatedById: ownerId },
        update: { enabled, updatedById: ownerId },
      });
      await tx.hotelAiSupportAudit.create({
        data: {
          hotelId,
          actorId: ownerId,
          action: enabled ? 'ENABLE' : 'DISABLE',
        },
      });
    });
    return this.setup(ownerId, hotelId);
  }

  private async propose(question: string, source: Source) {
    const classified = this.classify(question, source);
    if (!('fact' in classified) || !classified.fact || !classified.sourceType) {
      return {
        intent: classified.intent,
        reason: classified.reason ?? 'Không đủ dữ liệu.',
      };
    }
    const ref: SourceRef = {
      hotelId: source.hotelId,
      sourceType: classified.sourceType,
      recordId: source.recordId,
      version: source.version,
    };
    try {
      const generated = await this.provider.complete({
        message: classified.intent,
        draftAnswer: classified.fact,
        groundedFacts: [`${classified.sourceType}: ${classified.fact}`],
        history: [],
      });
      return {
        intent: classified.intent,
        answer: generated.answer,
        sourceRefs: [ref],
      };
    } catch {
      return {
        intent: classified.intent,
        reason: 'Dịch vụ AI chưa trả lời được; cần Chủ khách sạn tiếp nhận.',
      };
    }
  }

  async preview(ownerId: string, hotelId: string, question: string) {
    await this.owned(ownerId, hotelId);
    if (!question.trim() || question.length > 300)
      throw new BadRequestException('Câu hỏi phải có 1–300 ký tự.');
    const source = await this.source(hotelId);
    if (!source || !this.provider.configured())
      return {
        status: 'HANDOFF',
        reason: 'Thiếu nguồn được duyệt hoặc AI provider.',
      };
    const proposal = await this.propose(question, source);
    return {
      status: 'answer' in proposal ? 'DRAFT' : 'HANDOFF',
      ...proposal,
      sourceVersion: source.version,
    };
  }

  async processMessage(messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        content: true,
        senderId: true,
        conversation: {
          select: {
            id: true,
            userId: true,
            hotelId: true,
            aiAwaitingOwner: true,
          },
        },
      },
    });
    if (
      !message ||
      message.senderId !== message.conversation.userId ||
      message.conversation.aiAwaitingOwner
    )
      return;
    const { hotelId, id: conversationId } = message.conversation;
    const config = await this.prisma.hotelAiSupportConfig.findUnique({
      where: { hotelId },
    });
    if (!config?.enabled) return;
    const recent = await this.prisma.hotelAiSupportDraft.count({
      where: {
        conversation: { userId: message.senderId },
        createdAt: { gte: new Date(Date.now() - 60_000) },
      },
    });
    try {
      await this.prisma.hotelAiSupportDraft.create({
        data: {
          conversationId,
          sourceMessageId: messageId,
          intent: 'PENDING',
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return;
      throw error;
    }
    const source = await this.source(hotelId);
    const proposal =
      recent >= 5 || message.content.length > 500
        ? {
            intent: 'RATE_LIMIT',
            reason: 'Câu hỏi cần Chủ khách sạn tiếp nhận trực tiếp.',
          }
        : source && this.provider.configured()
          ? await this.propose(message.content, source)
          : {
              intent: 'UNAVAILABLE',
              reason:
                'Trợ lý không còn dữ liệu được duyệt hoặc provider khả dụng.',
            };
    const reason =
      'answer' in proposal ? 'AI_DRAFT_REQUIRES_OWNER' : proposal.reason;
    await this.prisma.$transaction(async (tx) => {
      await tx.hotelAiSupportDraft.update({
        where: { sourceMessageId: messageId },
        data: {
          status:
            'answer' in proposal
              ? HotelAiDraftStatus.PENDING
              : HotelAiDraftStatus.HANDOFF,
          intent: proposal.intent,
          answer: 'answer' in proposal ? proposal.answer : null,
          sourceRefs: 'sourceRefs' in proposal ? proposal.sourceRefs : [],
          sourceVersion: source?.version,
          handoffReason: 'answer' in proposal ? null : proposal.reason,
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          aiAwaitingOwner: true,
          aiHandoffReason: reason,
          aiHandoffAt: new Date(),
        },
      });
      await tx.hotelAiSupportAudit.create({
        data: {
          hotelId,
          action: 'answer' in proposal ? 'DRAFT_CREATED' : 'HANDOFF',
          draftId: messageId,
        },
      });
    });
  }

  async ownerDrafts(ownerId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, hotel: { ownerId, deletedAt: null } },
      select: { id: true },
    });
    if (!conversation)
      throw new NotFoundException(
        'Không tìm thấy cuộc trò chuyện thuộc quyền của bạn.',
      );
    return this.prisma.hotelAiSupportDraft.findMany({
      where: {
        conversationId,
        status: {
          in: [HotelAiDraftStatus.PENDING, HotelAiDraftStatus.HANDOFF],
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        sourceMessage: { select: { content: true, createdAt: true } },
      },
    });
  }

  async sendDraft(ownerId: string, draftId: string, content: string) {
    const text = content.trim();
    if (!text || text.length > 2000)
      throw new BadRequestException('Nội dung trả lời phải có 1–2000 ký tự.');
    const draft = await this.prisma.hotelAiSupportDraft.findFirst({
      where: {
        id: draftId,
        conversation: { hotel: { ownerId, deletedAt: null } },
      },
      select: {
        id: true,
        conversationId: true,
        status: true,
        sourceVersion: true,
        conversation: { select: { hotelId: true } },
      },
    });
    if (!draft) throw new NotFoundException('Không tìm thấy bản đề xuất.');
    if (
      draft.status !== HotelAiDraftStatus.PENDING &&
      draft.status !== HotelAiDraftStatus.HANDOFF
    )
      throw new ConflictException('Bản đề xuất đã được xử lý.');
    if (
      draft.status === HotelAiDraftStatus.PENDING &&
      draft.sourceVersion !==
        (await this.source(draft.conversation.hotelId))?.version
    ) {
      throw new ConflictException(
        'Nguồn khách sạn đã thay đổi; hãy kiểm tra trước khi gửi.',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.hotelAiSupportDraft.updateMany({
        where: { id: draftId, status: draft.status },
        data: {
          status: HotelAiDraftStatus.SENT,
          decidedById: ownerId,
          decidedAt: new Date(),
        },
      });
      if (claimed.count !== 1)
        throw new ConflictException('Bản đề xuất đã được xử lý.');
      const message = await tx.message.create({
        data: {
          conversationId: draft.conversationId,
          senderId: ownerId,
          content: text,
        },
        select: {
          id: true,
          conversationId: true,
          senderId: true,
          content: true,
          createdAt: true,
          readAt: true,
          sender: { select: { id: true, fullName: true, avatarUrl: true } },
        },
      });
      await tx.hotelAiSupportDraft.update({
        where: { id: draftId },
        data: { sentMessageId: message.id },
      });
      const awaitingOthers = await tx.hotelAiSupportDraft.count({
        where: {
          conversationId: draft.conversationId,
          status: {
            in: [HotelAiDraftStatus.PENDING, HotelAiDraftStatus.HANDOFF],
          },
        },
      });
      await tx.conversation.update({
        where: { id: draft.conversationId },
        data: {
          aiAwaitingOwner: awaitingOthers > 0,
          ...(awaitingOthers === 0
            ? { aiHandoffReason: null, aiHandoffAt: null }
            : {}),
          updatedAt: new Date(),
        },
      });
      await tx.hotelAiSupportAudit.create({
        data: {
          hotelId: draft.conversation.hotelId,
          actorId: ownerId,
          action: 'SEND_DRAFT',
          draftId,
        },
      });
      return message;
    });
  }

  async dismissDraft(ownerId: string, draftId: string) {
    const draft = await this.prisma.hotelAiSupportDraft.findFirst({
      where: {
        id: draftId,
        conversation: { hotel: { ownerId, deletedAt: null } },
      },
      select: {
        id: true,
        conversationId: true,
        status: true,
        conversation: { select: { hotelId: true } },
      },
    });
    if (!draft) throw new NotFoundException('Không tìm thấy bản đề xuất.');
    if (
      draft.status !== HotelAiDraftStatus.PENDING &&
      draft.status !== HotelAiDraftStatus.HANDOFF
    )
      throw new ConflictException('Bản đề xuất đã được xử lý.');
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.hotelAiSupportDraft.updateMany({
        where: { id: draft.id, status: draft.status },
        data: {
          status: HotelAiDraftStatus.DISMISSED,
          decidedById: ownerId,
          decidedAt: new Date(),
        },
      });
      if (changed.count !== 1)
        throw new ConflictException('Bản đề xuất đã được xử lý.');
      await tx.hotelAiSupportAudit.create({
        data: {
          hotelId: draft.conversation.hotelId,
          actorId: ownerId,
          action: 'DISMISS_DRAFT',
          draftId,
        },
      });
    });
    return {
      conversationId: draft.conversationId,
      status: 'DISMISSED' as const,
    };
  }
}
