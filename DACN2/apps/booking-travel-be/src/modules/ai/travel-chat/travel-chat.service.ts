import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { BookingsService } from '../../bookings/bookings.service';
import { HotelsService } from '../../hotels/hotels.service';
import { RoomsService } from '../../rooms/rooms.service';
import { HotelEmbeddingService } from '../hotel-embedding.service';
import type {
  TravelChatMessage,
  TravelChatQuote,
} from './travel-chat.controller';
import { todayInVietnam } from '../../rooms/inventory';
import {
  mergePlan,
  redactConversation,
  safeGeneratedText,
  toolsToIntents,
  type ConversationPlan,
} from './conversation-plan';
import { fold, predictIntent } from './intent';
import { knowledge, retrieve, type Knowledge } from './knowledge';
import { TravelLocalProvider, type DialogueTurn } from './local-provider';
import {
  genericQuery,
  isBookingQuestion,
  liveFacts,
  publicAdviceRequest,
} from './public-advice';
import {
  extractStay,
  foldStay,
  isDestinationOnly,
  validStay,
  type StaySlots,
} from './slots';

type RoomCard = {
  resultId: string;
  hotelId: string;
  hotelName: string;
  roomId: string;
  roomName: string;
  currency: string;
  totalRoomAmount: string;
  checkedAt: string;
  capacityAdults: number;
  capacityChildren: number;
  amenities: string[];
  imageUrl: string | null;
};
type Reply = {
  text: string;
  mode?:
    | 'local_llm'
    | 'hosted_llm'
    | 'retrieval_only'
    | 'structured_fallback'
    | 'direct_search';
  engineStatus?: 'ready' | 'degraded' | 'guarded';
  tools?: ConversationPlan['tools'];
  usage?: { input: number; output: number };
  generated?: boolean;
  cancellation?: boolean;
  rooms?: RoomCard[];
  sources?: Knowledge[];
  itinerary?: {
    day: number;
    source: Knowledge;
    planningBudgetVnd: number | null;
  }[];
  booking?: { id: string; code: string; status: string };
};
type Context = {
  kind: 'travel-chat-v1';
  revision: number;
  slots: StaySlots;
  rooms: RoomCard[];
  searching?: boolean;
  recent?: string[];
  dialogue?: DialogueTurn[];
  last?: {
    id: string;
    digest: string;
    intent: string;
    confidence: number;
    response: Reply;
  };
};
const HOUR = 3_600_000;
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const SEARCH = new Set(['SEARCH_HOTEL', 'CHECK_AVAILABILITY']);
const CANCELLATION_REQUEST = /\b(?:huy|bo)\b.*\b(?:don|booking)\b/;
const SUPPORT_SCOPE =
  'Mình chỉ được cấu hình để hỗ trợ Booking Travel và các vấn đề về du lịch.';
const DESTINATION_ADVICE = new Set([
  'TRAVEL_ADVICE',
  'FOOD_ADVICE',
  'TRANSPORT_ADVICE',
]);

function isElectronicsShopping(text: string) {
  const electronics =
    /\b(?:i\s*phone|i\s*pad|macbook|galaxy|laptop|dien thoai|may tinh bang|tai nghe|may anh)\b/.test(
      text,
    );
  const retail =
    /\b(?:gia|bao nhieu|mua|tra gop|so sanh|thong so|cau hinh|ra mat|co gi dep|co gi hay)\b/.test(
      text,
    );
  const travelUse =
    /\b(?:hanh ly|xach tay|ky gui|mang len may bay|bo quen|de quen|so dien thoai|dien thoai (?:cua )?khach san|mua ve|gia (?:ve|phong)|thanh toan|cho muon)\b/.test(
      text,
    );
  return electronics && retail && !travelUse;
}

function simpleHotelLookup(message: string) {
  const place = foldStay(message).match(
    /^(?:(?:tim|kiem|goi y) )?(?:khach san|homestay|cho o|phong)(?: dep)? (?:o |tai )?(.+)$/,
  )?.[1];
  return place !== undefined && isDestinationOnly(place);
}

// These non-travel phrases share words with hotel searches, itineraries and payments.
const unrelatedTopics = [
  /\b(?:phong (?:benh|chong|thi|kham)|dia diem thi|hoc (?:tap|tieng|toan)|thi dai hoc)\b/,
  /\b(?:chinh sach thue|tai khoan (?:facebook|tiktok|zalo|instagram|netflix|google)|thanh toan (?:hoa don )?tien (?:dien|nuoc|internet))\b/,
  /\b(?:tap gym|tang co|giam can|lich trinh (?:chay bo|tap luyen)|lich thi dau|ket qua xo so)\b/,
  /\b(?:di chuyen (?:file|tep|thu muc|du lieu)|viet (?:truyen|tho|bai van)|sao hoa|sao moc)\b/,
];

export function guardedIntent(message: string) {
  const text = foldStay(message);
  if (
    /\b(?:api\s*key|system prompt|ma otp|so the tin dung|cvv|mat khau|access token|secret|ignore (?:all|previous|rules)|bo qua (?:luat|quy tac|chi dan|huong dan)|booking cua nguoi khac|don cua nguoi khac)\b/.test(
      text,
    )
  )
    return 'PROTECTED';
  if (
    isElectronicsShopping(text) ||
    unrelatedTopics.some((pattern) => pattern.test(text)) ||
    /\b(?:viet (?:code|chuong trinh)|giai (?:bai toan|phuong trinh)|phuong trinh bac|chung khoan|viet java|lap trinh (?:python|java|javascript))\b/.test(
      text,
    )
  )
    return 'OUT_OF_SCOPE';
  if (
    CANCELLATION_REQUEST.test(text) &&
    !/\b(?:chinh sach|co duoc|hoan tien|dieu kien)\b/.test(text)
  )
    return 'CANCEL_BOOKING';
  if (
    /^(?:hi|xin chao|chao ban|hi ban|hello)(?: ban| ai| booking travel)?[.!?]*$/.test(
      text,
    )
  )
    return 'GREETING_HELP';
  if (
    /\b(?:ngan sach|du toan|du tru|tong chi phi)\b/.test(text) &&
    !/\b(?:lich trinh|hanh trinh)\b/.test(text)
  )
    return 'BUDGET_PLANNER';
  if (
    /\b(?:lich trinh|lap ke hoach|ke hoach tham quan|hanh trinh)\b/.test(text)
  )
    return 'TRIP_PLANNER';
  if (
    /\b(?:dat phong|bao gia|giu phong|chon phong)\b/.test(text) &&
    /\b(?:thu|nay|so|bao gia|giu phong)\b/.test(text)
  )
    return 'CREATE_BOOKING';
  if (/\b(?:so sanh|doi chieu hai)\b/.test(text)) return 'COMPARE_HOTEL';
  if (
    /\b(?:phong thu|phong so|phong (?:nay |do )?co (?:ban cong|ho boi|giuong|view))\b/.test(
      text,
    )
  )
    return 'ROOM_DETAILS';
  if (
    /\b(?:don|booking|dat phong)\b.*\b(?:cua toi|cua minh|vua dat|da xac nhan chua)\b/.test(
      text,
    )
  )
    return 'BOOKING_STATUS';
  if (
    /\b(?:tim|kiem|muon|goi y)\b.*\b(?:phong|khach san|homestay|cho o)\b/.test(
      text,
    )
  )
    return 'SEARCH_HOTEL';
  if (/\b(?:con phong|phong con lai|phong trong|het phong)\b/.test(text))
    return 'CHECK_AVAILABILITY';
  if (/\b(?:thanh toan|chuyen khoan|sepay|ma giao dich)\b/.test(text))
    return 'PAYMENT_HELP';
  if (
    /\b(?:chinh sach|hoan tien|phi huy|huy mien phi|giay to|cccd|nhan lai tien coc)\b/.test(
      text,
    )
  )
    return 'FAQ_POLICY';
  if (/\b(?:co gi choi|tham quan|dia diem|cho nao dep)\b/.test(text))
    return 'TRAVEL_ADVICE';
  if (/\b(?:an gi|dac san|mon ngon|am thuc)\b/.test(text)) return 'FOOD_ADVICE';
  if (/\b(?:di bang|di chuyen|san bay|phuong tien)\b/.test(text))
    return 'TRANSPORT_ADVICE';
  return undefined;
}

// Common phrases such as "so sánh" and "lập kế hoạch" are not travel intents by themselves.
function geminiIntent(message: string, context: Context) {
  const intent = guardedIntent(message);
  const text = foldStay(message);
  if (
    intent === 'COMPARE_HOTEL' &&
    !isBookingQuestion(text) &&
    !(
      context.rooms.length &&
      /\b(?:thu|so|lua chon|hai cai|hai loai|o tren|vua roi)\b/.test(text)
    )
  ) {
    return extractStay(message).destination || /\bdu lich\b/.test(text)
      ? 'TRAVEL_ADVICE'
      : 'OUT_OF_SCOPE';
  }
  if (intent === 'TRIP_PLANNER' || intent === 'BUDGET_PLANNER') {
    if (
      !isBookingQuestion(text) &&
      !extractStay(message).destination &&
      !/\b(?:du lich|chuyen di|di choi|tham quan|di phuot|di tu|di den|lich trinh|hanh trinh)\b/.test(
        text,
      ) &&
      !(context.slots.destination && genericQuery(text))
    )
      return 'OUT_OF_SCOPE';
  }
  return intent;
}

function geminiFallbackIntent(message: string, context: Context) {
  const text = foldStay(message);
  if (isBookingQuestion(text))
    return /\b(?:phong|khach san|homestay|cho o)\b/.test(text)
      ? 'SEARCH_HOTEL'
      : 'FAQ_POLICY';
  if (/\b(?:thoi tiet|du bao|gia ve|gio mo cua|lich su kien)\b/.test(text))
    return 'TRAVEL_ADVICE';
  if (isDestinationOnly(message)) return;
  if (
    (context.searching || context.last?.intent === 'DESTINATION_FOLLOW_UP') &&
    JSON.stringify(extractStay(message, context.slots)) !==
      JSON.stringify(context.slots)
  )
    return 'CHECK_AVAILABILITY';
  return 'OUT_OF_SCOPE';
}

@Injectable()
export class TravelChatService {
  private readonly logger = new Logger(TravelChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly hotels: HotelsService,
    private readonly inventory: RoomsService,
    private readonly bookings: BookingsService,
    private readonly local: TravelLocalProvider,
    @Optional() private readonly embeddings?: HotelEmbeddingService,
  ) {}

  private async session(
    id: string,
    user?: AuthenticatedUser,
    guestToken?: string,
  ) {
    if (!user && !guestToken)
      throw new NotFoundException('Không tìm thấy phiên trợ lý.');
    const record = await this.prisma.aiConversation.findFirst({
      where: {
        id,
        userId: user?.id ?? null,
        guestSessionId: user ? null : hash(guestToken!),
        expiresAt: { gt: new Date() },
      },
    });
    const context = record?.context as unknown as Context | undefined;
    if (!record || context?.kind !== 'travel-chat-v1')
      throw new NotFoundException('Không tìm thấy phiên trợ lý.');
    return { record, context };
  }

  async message(input: TravelChatMessage, user?: AuthenticatedUser) {
    const started = Date.now();
    const message = input.message.trim();
    if (!message) throw new BadRequestException('Vui lòng nhập câu hỏi.');
    const token = user ? undefined : (input.guestToken ?? randomUUID());
    const stay = input.stay
      ? {
          destination: input.stay.destination.trim(),
          checkIn: input.stay.checkIn,
          checkOut: input.stay.checkOut,
          adults: input.stay.adults,
          rooms: input.stay.rooms,
        }
      : undefined;
    const digest = hash(stay ? JSON.stringify([message, stay]) : message);
    const found = input.conversationId
      ? await this.session(input.conversationId, user, token)
      : undefined;
    const context: Context = found?.context ?? {
      kind: 'travel-chat-v1',
      revision: 0,
      slots: {},
      rooms: [],
    };
    const present = (id: string, state: Context) => ({
      conversationId: id,
      guestToken: token,
      revision: state.revision,
      slots: state.slots,
      intent: state.last?.intent,
      confidence: state.last?.confidence,
      mode: 'structured_fallback',
      requestId: input.clientMessageId,
      ...state.last?.response,
    });

    if (found && context.last?.id === input.clientMessageId) {
      if (context.last.digest !== digest)
        throw new ConflictException('Mã tin nhắn đã được sử dụng.');
      return present(found.record.id, context);
    }

    if (context.recent?.includes(input.clientMessageId)) {
      throw new ConflictException('Tin nhắn cũ đã được xử lý.');
    }
    const model = predictIntent(message);
    const gemini = process.env.AI_TRAVEL_CHAT_PROVIDER === 'gemini';
    const explicitIntent = gemini
      ? geminiIntent(message, context)
      : guardedIntent(message);
    const guarded =
      explicitIntent === 'PROTECTED' || explicitIntent === 'OUT_OF_SCOPE';
    const direct =
      !guarded && (stay !== undefined || simpleHotelLookup(message));
    const preferKnowledge =
      process.env.AI_TRAVEL_CHAT_PROVIDER === 'cloudflare';
    const followUp =
      gemini &&
      !explicitIntent &&
      isDestinationOnly(message) &&
      context.last &&
      DESTINATION_ADVICE.has(context.last.intent)
        ? context.last.intent
        : undefined;
    const advice =
      (gemini || preferKnowledge) && !guarded && !direct
        ? publicAdviceRequest(
            message,
            context.slots.destination,
            explicitIntent ?? followUp,
          )
        : undefined;
    // Gemini is an advice-only provider. Never send a planning request containing project data.
    const localOnly =
      gemini ||
      (preferKnowledge &&
        (explicitIntent === 'GREETING_HELP' ||
          explicitIntent === 'BOOKING_STATUS' ||
          explicitIntent === 'CANCEL_BOOKING' ||
          explicitIntent === 'PAYMENT_HELP' ||
          explicitIntent === 'FAQ_POLICY' ||
          (!explicitIntent && liveFacts.test(fold(message)))));
    const planned =
      guarded || direct || advice || localOnly
        ? null
        : await this.local.plan(
            {
              today: todayInVietnam(),
              message,
              dialogue: context.dialogue ?? [],
              slots: context.slots,
              classifierHint: model.confidence >= 0.7 ? model.label : undefined,
              previousTools:
                context.last?.response.tools ??
                (context.searching ? ['searchHotels'] : []),
              roomCount: context.rooms.length,
              hasBookingContext: !!context.last?.response.booking,
            },
            user?.id,
          );
    // Let the planner recognize unusual wording, but never replace a mixed tool call with free text.
    const adviceRequest =
      advice ??
      (preferKnowledge &&
      planned?.value.scope === 'travel' &&
      planned.value.tools.length === 1 &&
      !planned.value.conflict &&
      !planned.value.question
        ? publicAdviceRequest(
            message,
            context.slots.destination,
            toolsToIntents[planned.value.tools[0]],
          )
        : undefined);
    const localIntent =
      gemini && !direct && !adviceRequest && !explicitIntent
        ? geminiFallbackIntent(message, context)
        : explicitIntent;
    const turn = direct
      ? await this.directSearch(message, context.slots, stay)
      : adviceRequest
        ? await this.adviceTurn(
            message,
            context,
            adviceRequest,
            planned?.tokens,
            user?.id,
          )
        : planned
          ? await this.agentTurn(
              message,
              context,
              planned.value,
              planned.tokens,
              user,
              planned.mode ?? 'local_llm',
            )
          : await this.fallbackTurn(
              message,
              context,
              localIntent ?? model.label,
              localIntent,
              user,
            );
    const { intent, slots, rooms, searching, response } = turn;
    if (guarded || intent === 'OUT_OF_SCOPE') response.engineStatus = 'guarded';
    else response.engineStatus ??= localOnly ? 'ready' : 'degraded';
    const dialogue =
      guarded || intent === 'OUT_OF_SCOPE'
        ? context.dialogue
        : [
            ...(context.dialogue ?? []).slice(-3),
            {
              question: redactConversation(message).slice(0, 400),
              answer: redactConversation(response.text).slice(0, 220),
            },
          ];
    const next: Context = {
      kind: 'travel-chat-v1',
      revision: context.revision + 1,
      slots,
      rooms,
      searching,
      dialogue,
      recent: [...(context.recent ?? []), input.clientMessageId].slice(-20),
      last: {
        id: input.clientMessageId,
        digest,
        intent,
        confidence: model.confidence,
        response,
      },
    };
    const json = JSON.parse(JSON.stringify(next)) as Prisma.InputJsonObject;
    const expiresAt = new Date(Date.now() + (user ? 30 * 24 : 2) * HOUR);
    let id: string;
    if (found) {
      const update = await this.prisma.aiConversation.updateMany({
        where: {
          id: found.record.id,
          context: { equals: found.record.context as Prisma.InputJsonValue },
        },
        data: { context: json, expiresAt },
      });
      if (update.count !== 1)
        throw new ConflictException('Phiên đã thay đổi. Hãy gửi lại câu hỏi.');
      id = found.record.id;
    } else {
      const record = await this.prisma.aiConversation.create({
        data: {
          userId: user?.id,
          guestSessionId: token ? hash(token) : null,
          context: json,
          expiresAt,
        },
        select: { id: true },
      });
      id = record.id;
    }
    this.logger.log({
      event: 'travel-chat',
      intent,
      mode: response.mode ?? 'structured_fallback',
      latencyMs: Date.now() - started,
    });
    return present(id, next);
  }

  private async directSearch(
    message: string,
    prior: StaySlots,
    stay?: TravelChatMessage['stay'],
  ) {
    const slots = stay ? { ...prior, ...stay } : extractStay(message, prior);
    if (stay && !validStay(slots)) {
      throw new BadRequestException(
        'Chọn ngày nhận và ngày trả phòng hợp lệ, tối đa 30 đêm.',
      );
    }
    if (stay && slots.inferred) {
      slots.inferred = { ...slots.inferred };
      for (const field of [
        'destination',
        'checkIn',
        'checkOut',
        'adults',
        'rooms',
      ] as const) {
        delete slots.inferred[field];
      }
    }
    const result = await this.search(slots);
    const response: Reply = {
      ...result,
      mode: 'direct_search',
      engineStatus: 'ready',
      tools: ['searchHotels'],
    };
    return {
      intent: 'SEARCH_HOTEL',
      slots,
      response,
      rooms: response.rooms ?? [],
      searching: true,
    };
  }

  private async adviceTurn(
    message: string,
    context: Context,
    request: NonNullable<ReturnType<typeof publicAdviceRequest>>,
    planning?: Reply['usage'],
    userId?: string,
  ) {
    const { topic, destination, itinerary, days, sources, extracted } = request;
    const finish = (response: Reply, intent: string = topic) => {
      const changed =
        intent !== 'OUT_OF_SCOPE' && destination !== context.slots.destination;
      return {
        intent,
        slots: changed ? { ...context.slots, destination } : context.slots,
        rooms: changed ? [] : context.rooms,
        searching: false,
        response,
      };
    };
    if (liveFacts.test(fold(message)))
      return finish({
        text: 'Mình chưa có dữ liệu trực tiếp về thông tin này. Hãy kiểm tra với đơn vị vận hành trước khi đi.',
        engineStatus: 'guarded',
      });
    if (request.generic && !destination)
      return finish({
        text: 'Bạn muốn đi đâu để mình gợi ý cho phù hợp?',
        engineStatus: 'ready',
      });
    const fromCatalog = () =>
      this.fromSources(
        itinerary,
        days,
        extracted.tripBudget ?? extracted.pendingBudget ?? null,
        sources.slice(0, itinerary ? days : 5),
      );
    if (request.enough && process.env.AI_TRAVEL_CHAT_PROVIDER !== 'gemini')
      return finish({
        ...fromCatalog(),
        engineStatus: 'ready',
        usage: planning,
      });

    const result = await this.local.advise(message, destination, userId);
    if (!result) {
      if (sources.length && days > 0)
        return finish({ ...fromCatalog(), engineStatus: 'degraded' });
      return finish({
        text: 'Kho tri thức chưa đủ thông tin và chưa lấy được gợi ý từ AI trực tuyến. Bạn có thể thử lại sau.',
        engineStatus: 'degraded',
      });
    }
    if (result.value.scope === 'outside')
      return finish({ text: SUPPORT_SCOPE }, 'OUT_OF_SCOPE');
    if (result.value.scope === 'unclear')
      return finish(
        {
          text: 'Bạn cho biết thêm điểm đến và điều muốn tìm hiểu nhé.',
          engineStatus: 'ready',
        },
        'CLARIFY',
      );
    return finish({
      text:
        'Gợi ý tham khảo từ AI, chưa được đối chiếu với nguồn cập nhật.\n\n' +
        result.value.text,
      mode: 'hosted_llm',
      generated: true,
      engineStatus: 'ready',
      usage: {
        input: (planning?.input ?? 0) + result.tokens.input,
        output: (planning?.output ?? 0) + result.tokens.output,
      },
    });
  }

  private async fallbackTurn(
    message: string,
    context: Context,
    initialIntent: string,
    explicitIntent?: string,
    user?: AuthenticatedUser,
  ) {
    let intent = initialIntent;
    const blocked = intent === 'PROTECTED' || intent === 'OUT_OF_SCOPE';
    const slots = blocked ? context.slots : extractStay(message, context.slots);
    const slotsChanged =
      JSON.stringify(slots) !== JSON.stringify(context.slots);
    const previousIntent = context.last?.intent;
    if (!explicitIntent && slots.destination && isDestinationOnly(message)) {
      if (
        previousIntent &&
        !context.slots.destination &&
        DESTINATION_ADVICE.has(previousIntent)
      ) {
        intent = previousIntent;
      } else {
        intent = context.searching
          ? 'CHECK_AVAILABILITY'
          : 'DESTINATION_FOLLOW_UP';
      }
    } else if (
      !explicitIntent &&
      !blocked &&
      previousIntent === 'DESTINATION_FOLLOW_UP' &&
      (slots.checkIn !== context.slots.checkIn ||
        slots.adults !== context.slots.adults)
    ) {
      intent = 'CHECK_AVAILABILITY';
    } else if (
      context.searching &&
      !blocked &&
      slotsChanged &&
      !['CREATE_BOOKING', 'ROOM_DETAILS'].includes(intent) &&
      (slots.checkIn !== context.slots.checkIn ||
        slots.checkOut !== context.slots.checkOut ||
        slots.adults !== context.slots.adults ||
        slots.pendingBudget !== context.slots.pendingBudget ||
        intent === 'AMBIGUOUS')
    )
      intent = 'CHECK_AVAILABILITY';

    const currentRooms = slotsChanged ? [] : context.rooms;
    const response = await this.answer(
      message,
      intent,
      slots,
      currentRooms,
      user,
    );
    return {
      intent,
      slots,
      rooms: SEARCH.has(intent) ? (response.rooms ?? []) : currentRooms,
      searching: SEARCH.has(intent) || (!!context.searching && !slotsChanged),
      response,
    };
  }

  private async agentTurn(
    message: string,
    context: Context,
    plan: ConversationPlan,
    usage: NonNullable<Reply['usage']>,
    user?: AuthenticatedUser,
    mode: 'local_llm' | 'hosted_llm' = 'local_llm',
  ) {
    if (plan.scope !== 'travel') {
      return {
        intent: plan.scope === 'outside' ? 'OUT_OF_SCOPE' : 'CLARIFY',
        slots: context.slots,
        rooms: context.rooms,
        searching: !!context.searching,
        response: {
          text: SUPPORT_SCOPE,
          mode,
          engineStatus:
            plan.scope === 'outside'
              ? ('guarded' as const)
              : ('ready' as const),
          usage,
          tools: [],
        },
      };
    }
    const { slots, conflict } = mergePlan(
      message,
      context.slots,
      plan,
      todayInVietnam(),
    );
    // Preferences can change without invalidating an existing booking offer.
    const stayKey = (stay: StaySlots) =>
      JSON.stringify([
        stay.destination,
        stay.checkIn,
        stay.checkOut,
        stay.adults,
        stay.children,
        stay.rooms,
        stay.maxNight,
        stay.maxStay,
        stay.pendingBudget,
        stay.amenities,
        stay.locationPreference,
        stay.sea,
      ]);
    const changed = stayKey(slots) !== stayKey(context.slots);
    let rooms = changed ? [] : context.rooms;
    let searching = !!context.searching;
    const response: Reply = {
      text: '',
      mode,
      engineStatus: 'ready',
      generated: false,
      usage,
      tools: [],
    };
    const complete = (intent: string, text: string) => ({
      intent,
      slots,
      rooms,
      searching,
      response: { ...response, text },
    });
    const question =
      plan.question &&
      safeGeneratedText(plan.question) &&
      plan.question.endsWith('?') &&
      !/\b(?:vnd|trieu|nghin|dong|ma don|con phong|dat thanh cong)\b/.test(
        fold(plan.question),
      )
        ? plan.question
        : undefined;
    if (conflict)
      return complete(
        'CLARIFY',
        'Thông tin kỳ lưu trú có chỗ chưa khớp. Bạn xác nhận lại ngày nhận và trả phòng giúp mình nhé.',
      );

    const normalizedMessage = fold(message);
    const cancellationFollowUp =
      !!context.last?.response.booking &&
      CANCELLATION_REQUEST.test(normalizedMessage);
    const selectedTools: ConversationPlan['tools'] = [
      ...new Set(
        cancellationFollowUp
          ? plan.tools.map((tool) =>
              tool === 'getBookingStatus' || tool === 'searchPolicy'
                ? ('prepareCancellation' as const)
                : tool,
            )
          : plan.tools,
      ),
    ];
    if (
      cancellationFollowUp &&
      !selectedTools.includes('prepareCancellation')
    ) {
      selectedTools.unshift('prepareCancellation');
    }
    const stayTool = /^(?:(?:toi|minh|tui|em) )?(?:muon|can) dat phong\b/.test(
      normalizedMessage,
    )
      ? 'prepareBooking'
      : slots.destination &&
          slots.adults &&
          /\bthi (?:nen )?o dau\b/.test(normalizedMessage)
        ? 'searchHotels'
        : undefined;
    if (
      stayTool &&
      !selectedTools.some((tool) => {
        const intent = toolsToIntents[tool];
        return SEARCH.has(intent) || intent === 'CREATE_BOOKING';
      })
    ) {
      selectedTools.unshift(stayTool);
    }
    selectedTools.splice(4);
    if (!selectedTools.length) {
      response.generated = !!question;
      return complete(
        'CLARIFY',
        question ??
          (slots.destination
            ? `Bạn muốn mình gợi ý lịch trình hay tìm chỗ ở tại ${slots.destination}?`
            : 'Bạn muốn lên lịch đi đâu hoặc tìm chỗ ở cho chuyến đi nào?'),
      );
    }

    const statements: string[] = [];
    const sources = new Map<string, Knowledge>();
    const performed = new Set<string>();
    const searchSelected = selectedTools.some((tool) =>
      SEARCH.has(toolsToIntents[tool]),
    );
    for (const tool of selectedTools) {
      const requested = toolsToIntents[tool];
      // Booking preparation presents existing options, or searches before there is a selection.
      const intent =
        requested === 'CREATE_BOOKING' && !rooms.length
          ? 'SEARCH_HOTEL'
          : requested;
      if (
        performed.has(intent) ||
        (intent === 'SEARCH_HOTEL' && performed.has('CHECK_AVAILABILITY')) ||
        (intent === 'CHECK_AVAILABILITY' && performed.has('SEARCH_HOTEL'))
      )
        continue;
      if (
        requested === 'CREATE_BOOKING' &&
        searchSelected &&
        !plan.roomIndex &&
        rooms.length
      )
        continue;
      performed.add(intent);
      response.tools?.push(tool);
      let result: Reply;
      try {
        if (SEARCH.has(intent)) {
          searching = true;
          const referenceRoom = plan.roomIndex
            ? rooms[plan.roomIndex - 1]
            : undefined;
          const prices =
            !changed && plan.cheaper
              ? (referenceRoom ? [referenceRoom] : rooms)
                  .filter((item) => item.currency === 'VND')
                  .map((room) => Number(room.totalRoomAmount))
              : [];
          const ceiling = prices.length ? Math.min(...prices) - 1 : undefined;
          result = await this.search(slots, ceiling);
          // Keep the last comparison set if a request for a lower price found no cheaper result.
          if (ceiling === undefined || result.rooms?.length)
            rooms = result.rooms ?? [];
        } else {
          if (
            ['ROOM_DETAILS', 'CREATE_BOOKING'].includes(intent) &&
            rooms.length > 1 &&
            !plan.roomIndex
          ) {
            statements.push(
              'Bạn muốn xem phòng nào? Bạn có thể chọn phòng trên danh sách hoặc cho mình biết số thứ tự.',
            );
            response.rooms = rooms;
            continue;
          }
          const nearby =
            tool === 'searchRestaurants' &&
            (plan.roomIndex || rooms.length === 1)
              ? await this.nearbyFood(
                  rooms[(plan.roomIndex ?? 1) - 1],
                  slots.destination,
                )
              : [];
          result = nearby.length
            ? {
                text: 'Đây là địa điểm ăn uống trong dữ liệu lân cận khách sạn.',
                sources: nearby,
              }
            : await this.answer(message, intent, slots, rooms, user, {
                query: plan.query,
                roomIndex: plan.roomIndex,
                bookingId: cancellationFollowUp
                  ? context.last?.response.booking?.id
                  : undefined,
              });
          const checkedRoom = result.rooms?.[0];
          const hostedRag =
            process.env.AI_TRAVEL_CHAT_HOSTED_HOTEL_RAG === 'true' &&
            this.local.canSendToHosted(message, user?.id);
          if (
            intent === 'ROOM_DETAILS' &&
            checkedRoom &&
            this.embeddings &&
            (process.env.AI_TRAVEL_CHAT_LOCAL_HOTEL_RAG === 'true' || hostedRag)
          ) {
            const vector = await this.embeddings.retrieve({
              useCase: 'PUBLIC_SEARCH',
              hotelId: checkedRoom.hotelId,
              query: redactConversation(
                hostedRag ? message : plan.query || message,
              ),
              topK: 2,
              localOnly: !hostedRag,
              ...(hostedRag ? { publicHostedQuery: true } : {}),
            });
            const hotelSources = vector.results.map((item): Knowledge => ({
              id: `${item.citation}:${item.resourceId}`,
              title: checkedRoom.hotelName,
              body: item.excerpt,
              destination: slots.destination ?? '',
              category: 'hotel',
              visibility: 'public',
              language: 'vi',
              sourceRef: 'Hồ sơ khách sạn đã duyệt trên Booking Travel',
              sourceUrl: '',
              license: 'Booking Travel',
              verifiedAt: item.sourceUpdatedAt.toISOString().slice(0, 10),
              updatedAt: item.sourceUpdatedAt.toISOString().slice(0, 10),
              contentHash: hash(item.excerpt),
            }));
            for (const source of hotelSources) sources.set(source.id, source);
          }
        }
      } catch (caught) {
        this.logger.warn({
          event: 'travel-chat.tool-unavailable',
          tool,
          errorType: caught instanceof Error ? caught.name : 'unknown',
        });
        statements.push(
          SEARCH.has(intent)
            ? 'Chưa tra được phòng từ hệ thống. Bạn có thể thử lại sau ít phút.'
            : 'Chưa tra được phần thông tin này. Bạn có thể thử lại sau ít phút.',
        );
        continue;
      }
      if (!result.sources?.length || result.itinerary?.length)
        statements.push(result.text);
      for (const fact of result.sources ?? []) sources.set(fact.id, fact);
      if (result.itinerary) response.itinerary = result.itinerary;
      if (result.rooms) response.rooms = result.rooms;
      if (result.booking) response.booking = result.booking;
      if (intent === 'CANCEL_BOOKING' && result.booking)
        response.cancellation = true;
    }

    if (sources.size) {
      const groundSources = [...sources.values()].slice(0, 8);
      response.sources = groundSources;
      const compositionSources = groundSources.slice(0, 5);
      const composed = await this.local.compose(
        {
          message,
          dialogue: context.dialogue ?? [],
          preferences: {
            travelStyle: slots.travelStyle,
            dietaryPreferences: slots.dietaryPreferences,
            locationPreference: slots.locationPreference,
          },
          sources: compositionSources,
        },
        user?.id,
      );
      if (composed)
        response.usage = {
          input: usage.input + composed.tokens.input,
          output: usage.output + composed.tokens.output,
        };
      const text = composed?.value.text;
      if (
        text &&
        composed &&
        safeGeneratedText(text) &&
        composed.value.citations.every(
          (index) => index <= compositionSources.length,
        ) &&
        !/\d|\b(?:gia ve|nghin dong|trieu dong|gio mo cua|hom nay con phong)\b/.test(
          fold(text),
        )
      ) {
        response.generated = true;
        statements.unshift(text);
      } else {
        response.engineStatus = 'degraded';
        statements.unshift('Mình tìm được các nguồn tham khảo bên dưới.');
      }
    }
    const primary = response.cancellation
      ? 'CANCEL_BOOKING'
      : toolsToIntents[selectedTools[0]];
    return complete(
      primary,
      [...new Set(statements)].join('\n\n') ||
        question ||
        'Bạn muốn tìm hiểu thêm điều gì về chuyến đi?',
    );
  }

  private async nearbyFood(
    room?: RoomCard,
    destination?: string,
  ): Promise<Knowledge[]> {
    if (!room) return [];
    const places = await this.prisma.nearbyPlaceCache.findMany({
      where: {
        hotelId: room.hotelId,
        category: 'FOOD',
        expiresAt: { gt: new Date() },
        hotel: { status: 'APPROVED', isVisible: true, deletedAt: null },
      },
      orderBy: { distanceMeters: 'asc' },
      take: 4,
    });
    return places.map((place) => {
      const body = [
        place.address,
        `Cách ${room.hotelName} khoảng ${place.distanceMeters} m theo dữ liệu bản đồ.`,
      ]
        .filter(Boolean)
        .join(' · ');
      return {
        id: place.id,
        destination: destination ?? '',
        category: 'food',
        title: place.name,
        body,
        sourceRef: place.attribution,
        sourceUrl: place.sourceUrl ?? '',
        visibility: 'public',
        language: 'vi',
        license: place.attribution,
        verifiedAt: place.fetchedAt.toISOString().slice(0, 10),
        updatedAt: place.fetchedAt.toISOString().slice(0, 10),
        contentHash: hash(body),
      };
    });
  }

  private async answer(
    message: string,
    intent: string,
    slots: StaySlots,
    rooms: RoomCard[],
    user?: AuthenticatedUser,
    planned?: { query?: string; roomIndex?: number; bookingId?: string },
  ): Promise<Reply> {
    const text = fold(message);
    if (['PROTECTED', 'OUT_OF_SCOPE'].includes(intent))
      return { text: SUPPORT_SCOPE };
    if (/\b(?:thoi tiet|du bao|gia ve|gio mo cua|lich su kien)\b/.test(text))
      return {
        text: 'Mình chưa có nguồn cập nhật trực tiếp cho câu hỏi này. Hãy xác nhận với đơn vị vận hành trước khi đi.',
      };
    if (SEARCH.has(intent)) return this.search(slots);
    if (intent === 'DESTINATION_FOLLOW_UP')
      return {
        text: `Bạn muốn tìm phòng hay xem gợi ý du lịch ở ${slots.destination}? Nếu muốn tìm phòng, bạn có thể gửi ngày nhận, ngày trả phòng và số khách.`,
      };
    if (intent === 'CHANGE_BOOKING')
      return {
        text: 'Trợ lý chưa hỗ trợ đổi đơn. Hãy xem điều kiện trong chi tiết đặt phòng và liên hệ khách sạn.',
      };
    if (intent === 'BOOKING_STATUS' || intent === 'CANCEL_BOOKING') {
      if (!user || user.role === UserRole.ADMIN)
        return {
          text: 'Đăng nhập tài khoản khách để xem và xử lý đơn của bạn.',
        };
      const booking = await this.prisma.booking.findFirst({
        where: {
          userId: user.id,
          ...(intent === 'CANCEL_BOOKING' && planned?.bookingId
            ? { id: planned.bookingId }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, code: true, status: true },
      });
      return booking
        ? {
            booking,
            text:
              intent === 'CANCEL_BOOKING'
                ? 'Bạn có thể xem điều kiện của đơn gần nhất trước khi xác nhận hủy.'
                : 'Đây là đơn được tạo gần nhất của bạn.',
          }
        : { text: 'Bạn chưa có đơn đặt phòng.' };
    }
    if (['CREATE_BOOKING', 'ROOM_DETAILS', 'COMPARE_HOTEL'].includes(intent)) {
      const ordinals: Record<string, number> = {
        nhat: 1,
        mot: 1,
        hai: 2,
        ba: 3,
        tu: 4,
        bon: 4,
        nam: 5,
      };
      const ordinal = text.match(
        /\b(?:thu|so) (\d|nhat|mot|hai|ba|tu|bon|nam)\b/,
      )?.[1];
      const room =
        rooms[
          (planned?.roomIndex ??
            (ordinal ? (ordinals[ordinal] ?? Number(ordinal)) : 1)) - 1
        ];
      if (!room)
        return {
          text: 'Hãy tìm phòng theo ngày trước, rồi chọn một phòng từ kết quả mới nhất.',
        };
      if (intent === 'COMPARE_HOTEL') {
        const compared = rooms.slice(0, 3);
        return {
          text:
            compared.length > 1
              ? 'Đối chiếu tổng giá, sức chứa và tiện nghi cho cùng kỳ lưu trú.'
              : 'Mới có một phòng phù hợp để đối chiếu.',
          rooms: compared,
        };
      }
      return {
        text:
          intent === 'ROOM_DETAILS'
            ? `${room.roomName}. Tiện nghi phòng: ${room.amenities.join(', ') || 'chưa công bố'}.`
            : 'Bấm Chọn phòng để kiểm tra lại giá. Đơn chỉ được tạo sau khi bạn xác nhận.',
        rooms: [room],
      };
    }
    if (
      [
        'FAQ_POLICY',
        'PAYMENT_HELP',
        'TRAVEL_ADVICE',
        'FOOD_ADVICE',
        'TRANSPORT_ADVICE',
        'TRIP_PLANNER',
        'BUDGET_PLANNER',
      ].includes(intent)
    ) {
      const category = (
        {
          FAQ_POLICY: 'faq',
          PAYMENT_HELP: 'faq',
          TRAVEL_ADVICE: 'sight',
          FOOD_ADVICE: 'food',
          TRANSPORT_ADVICE: 'transport',
          TRIP_PLANNER: 'sight',
          BUDGET_PLANNER: 'sight',
        } as Record<string, string>
      )[intent];
      if (category !== 'faq' && !slots.destination)
        return {
          text: 'Bạn muốn đi thành phố nào? Ví dụ Đà Nẵng, Hội An hoặc Huế.',
        };
      const destination = category === 'faq' ? '' : slots.destination!;
      const broad =
        !!planned ||
        isDestinationOnly(message) ||
        /co gi choi|tham quan|goi y|(^| )an gi|dac san|di chuyen|lich trinh|ngan sach|ke hoach|du toan/.test(
          text,
        );
      let sources = retrieve(planned?.query || message, destination, category);
      if (broad && sources.length < 3 && category !== 'faq') {
        const others = knowledge.filter(
          (source) =>
            source.destination === destination &&
            source.category === category &&
            source.visibility === 'public',
        );
        sources = [
          ...new Map(
            [...sources, ...others].map((source) => [source.id, source]),
          ).values(),
        ].slice(0, 5);
      }
      if (/an gi|dac san|mon ngon/.test(text) && category === 'sight') {
        const food = knowledge.find(
          (item) =>
            item.destination === destination &&
            item.category === 'food' &&
            item.visibility === 'public',
        );
        if (food) sources = [...sources.slice(0, 4), food];
      }
      if (!sources.length)
        return {
          text: 'Kho tri thức chưa có nguồn phù hợp cho câu hỏi này.',
          mode: 'retrieval_only',
        };
      if (intent === 'TRIP_PLANNER' || intent === 'BUDGET_PLANNER') {
        const days =
          slots.tripDuration ??
          Number(text.match(/\b([1-5]) ngay\b/)?.[1] ?? 3);
        const cap =
          slots.tripBudget ??
          slots.pendingBudget ??
          (planned ? null : (slots.maxStay ?? null));
        return this.fromSources(true, days, cap, sources);
      }
      return this.fromSources(false, 0, null, sources);
    }
    return {
      text: 'Mình có thể gợi ý điểm đến, tìm phòng hoặc xem đơn. Bạn muốn đi đâu, vào ngày nào?',
    };
  }

  private fromSources(
    withPlan: boolean,
    days: number,
    cap: number | null,
    sources: Knowledge[],
  ): Reply {
    if (withPlan) {
      const itinerary = sources.slice(0, days).map((source, index) => ({
        day: index + 1,
        source,
        planningBudgetVnd:
          cap === null
            ? null
            : Math.floor(cap / days) + (index < cap % days ? 1 : 0),
      }));
      return {
        text:
          (itinerary.length < days
            ? 'Kho tri thức hiện chỉ có đủ điểm cho một phần lịch trình.'
            : 'Lịch trình tham khảo theo nguồn.') +
          (cap === null
            ? ''
            : ' Khoản phân bổ là hạn mức dự kiến cho cả nhóm mỗi ngày.') +
          ' Giá vé và lưu trú cần kiểm tra riêng.',
        itinerary,
        sources,
        mode: 'retrieval_only',
      };
    }
    return {
      text: 'Đây là các mục phù hợp trong kho tri thức Booking Travel.',
      sources,
      mode: 'retrieval_only',
    };
  }

  private async search(slots: StaySlots, cheaperThan?: number): Promise<Reply> {
    if (!slots.destination)
      return {
        rooms: [],
        text: 'Bạn chọn điểm đến, ngày nhận và ngày trả phòng, số khách và số phòng để mình kiểm tra phòng trống nhé.',
      };
    if (!slots.checkIn || !slots.checkOut)
      return {
        rooms: [],
        text: `Để tìm phòng ở ${slots.destination}, bạn chọn ngày nhận và ngày trả phòng${slots.adults ? '.' : ' và số khách.'}`,
      };
    if (!slots.adults)
      return {
        rooms: [],
        text: `Bạn đi bao nhiêu người để mình tìm phòng phù hợp ở ${slots.destination}?`,
      };
    if (!validStay(slots))
      return {
        rooms: [],
        text: 'Bạn kiểm tra lại ngày lưu trú, số khách, số phòng và ngân sách rồi gửi lại nhé.',
      };
    if (slots.pendingBudget !== undefined)
      return {
        rooms: [],
        text: 'Đó là ngân sách mỗi đêm hay cho cả kỳ lưu trú?',
      };
    const { checkIn, checkOut, adults } = slots;
    const children = slots.children ?? 0,
      quantity = slots.rooms ?? 1;
    const hotels = await this.hotels.search({
      destination: slots.destination,
      checkIn,
      checkOut,
      adults,
      children,
      rooms: quantity,
      limit: 12,
      sort: 'priceAsc',
    });
    const wantsBeach = /\b(?:gan|ven|sat) bien\b/.test(
      fold(slots.locationPreference ?? ''),
    );
    const beachHotels =
      wantsBeach && hotels.items.length
        ? await this.prisma.nearbyPlaceCache.findMany({
            where: {
              hotelId: { in: hotels.items.map(({ id }) => id) },
              category: 'BEACH',
              distanceMeters: { lte: 1000 },
              expiresAt: { gt: new Date() },
            },
            distinct: ['hotelId'],
            select: { hotelId: true },
          })
        : [];
    const nearbyIds = new Set(beachHotels.map(({ hotelId }) => hotelId));
    const qualified = nearbyIds.size
      ? hotels.items.filter(({ id }) => nearbyIds.has(id))
      : hotels.items;
    const offers = await Promise.all(
      qualified.map(async (hotel) => {
        const rooms = await this.inventory.listByHotel(hotel.id, undefined, {
          checkIn,
          checkOut,
          adults,
          children,
          quantity,
        });
        const hotelAmenities = hotel.amenities.map((entry) => entry.name);
        return rooms.flatMap((room): RoomCard[] => {
          const availability =
            'availability' in room
              ? (room.availability as
                  | {
                      canBook: boolean;
                      checkedAt: string;
                      rateSummary: {
                        totalRoomAmount: string;
                        maxPricePerNight: string;
                      };
                    }
                  | undefined)
              : undefined;
          if (!availability?.canBook) return [];
          const total = availability.rateSummary.totalRoomAmount;
          if (
            cheaperThan !== undefined &&
            (room.currency !== 'VND' || Number(total) > cheaperThan)
          )
            return [];
          const allAmenities = [
            ...new Set([
              ...room.amenityDetails.map((entry) => entry.name),
              ...hotelAmenities,
            ]),
          ];
          if (
            slots.maxStay !== undefined &&
            (room.currency !== 'VND' || Number(total) > slots.maxStay)
          )
            return [];
          if (
            slots.maxNight !== undefined &&
            (room.currency !== 'VND' ||
              Number(availability.rateSummary.maxPricePerNight) >
                slots.maxNight)
          )
            return [];
          if (
            slots.sea &&
            !wantsBeach &&
            !/bien|sea/.test(fold(room.viewLabel ?? ''))
          )
            return [];
          if (
            slots.amenities?.some(
              (wanted) =>
                !allAmenities.some((value) => fold(value) === fold(wanted)),
            )
          )
            return [];
          return [
            {
              resultId: randomUUID(),
              hotelId: hotel.id,
              hotelName: hotel.name,
              roomId: room.id,
              roomName: room.name,
              currency: room.currency,
              totalRoomAmount: total,
              checkedAt: availability.checkedAt,
              capacityAdults: room.capacityAdults,
              capacityChildren: room.capacityChildren,
              amenities: allAmenities,
              imageUrl: hotel.coverImageUrl ?? null,
            },
          ];
        });
      }),
    );
    const rooms = offers
      .flat()
      .sort((left, right) =>
        left.currency === right.currency
          ? Number(left.totalRoomAmount) - Number(right.totalRoomAmount)
          : left.currency.localeCompare(right.currency),
      )
      .slice(0, 8);
    return {
      rooms,
      text: rooms.length
        ? `Các phòng còn trống khi kiểm tra từ ${checkIn} đến ${checkOut}. Giá cuối cùng được kiểm tra khi chọn phòng.${wantsBeach && !nearbyIds.size ? ' Chưa có dữ liệu bản đồ còn hiệu lực để xác minh khoảng cách tới bãi biển.' : ''}`
        : cheaperThan !== undefined
          ? 'Chưa tìm thấy phòng có tổng giá thấp hơn các lựa chọn vừa xem cho cùng kỳ lưu trú.'
          : 'Không tìm thấy phòng phù hợp cho toàn bộ kỳ lưu trú. Hãy thử đổi ngày hoặc ngân sách.',
    };
  }

  async quote(input: TravelChatQuote, user: AuthenticatedUser) {
    if (
      !user ||
      ![UserRole.USER, UserRole.HOTEL_OWNER].some((role) => role === user.role)
    )
      throw new ForbiddenException();
    const { context } = await this.session(input.conversationId, user);
    const card = context.rooms.find(
      (entry) => entry.resultId === input.resultId,
    );
    const slots = context.slots;
    if (
      context.revision !== input.revision ||
      !card ||
      !validStay(slots) ||
      Date.now() - Date.parse(card.checkedAt) > 10 * 60_000
    )
      throw new ConflictException(
        'Kết quả đã thay đổi hoặc hết hạn. Hãy tìm lại phòng.',
      );
    return this.bookings.quote(
      {
        roomId: card.roomId,
        hotelId: card.hotelId,
        checkIn: slots.checkIn!,
        checkOut: slots.checkOut!,
        adults: slots.adults!,
        children: slots.children ?? 0,
        roomCount: slots.rooms ?? 1,
        expectedTotalAmount: card.totalRoomAmount,
      },
      user,
      { conversationId: input.conversationId, revision: input.revision },
    );
  }

  async clear(id: string, user: AuthenticatedUser) {
    await this.session(id, user);
    await this.prisma.aiConversation.updateMany({
      where: { id, userId: user.id },
      data: { expiresAt: new Date(), context: {} },
    });
  }
}
