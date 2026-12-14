import { planSchema, mergePlan } from './conversation-plan';
import { TravelLocalProvider } from './local-provider';

const input = {
  today: '2026-12-13',
  message: 'Tui đi Hội An với bồ',
  dialogue: [{ question: 'Mình thích dạo bộ', answer: 'Bạn muốn đi đâu?' }],
  slots: {},
  classifierHint: 'AMBIGUOUS',
  previousTools: [],
  roomCount: 0,
  destinations: ['Hội An'],
};

describe('AI travel chat provider', () => {
  const previous = { ...process.env };

  beforeEach(() => {
    process.env.AI_TRAVEL_CHAT_PROVIDER = 'ollama';
    delete process.env.AI_TRAVEL_CHAT_OLLAMA_URL;
  });
  afterEach(() => {
    jest.restoreAllMocks();
    for (const name of [
      'AI_TRAVEL_CHAT_PROVIDER',
      'AI_TRAVEL_CHAT_OLLAMA_URL',
    ]) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });

  function ollama(value: object) {
    return new Response(
      JSON.stringify({
        message: { content: JSON.stringify(value) },
        prompt_eval_count: 116,
        eval_count: 21,
      }),
    );
  }

  it('sends scoped dialogue and validates a multi-tool plan', async () => {
    const plan = {
      scope: 'travel',
      tools: ['searchHotels', 'searchAttractions'],
      update: { destination: 'Hội An', adults: 2 },
      inferred: ['adults'],
    };
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(ollama(plan));
    expect(
      await new TravelLocalProvider().plan({
        ...input,
        message: 'Hội An a@b.example',
      }),
    ).toEqual({ value: plan, tokens: { input: 116, output: 21 } });
    expect(fetch.mock.calls[0][0]).toEqual(
      new URL('http://127.0.0.1:11435/api/chat'),
    );
    const body = fetch.mock.calls[0][1]?.body;
    expect(body).toEqual(expect.stringContaining('Mình thích dạo bộ'));
    expect(body).not.toEqual(expect.stringContaining('a@b.example'));
  });

  it('discards unknown tools and blocks a non-loopback endpoint', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(ollama({ scope: 'travel', tools: ['unknown'] }));
    expect(await new TravelLocalProvider().plan(input)).toBeNull();
    process.env.AI_TRAVEL_CHAT_OLLAMA_URL = 'https://example.test';
    expect(await new TravelLocalProvider().plan(input)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([429, 503])('degrades and backs off on HTTP %i', async (status) => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status }));
    const provider = new TravelLocalProvider();
    expect(await provider.plan(input)).toBeNull();
    expect(await provider.plan(input)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('degrades on an Ollama timeout', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    expect(await new TravelLocalProvider().plan(input)).toBeNull();
  });

  it('backs off composition without blocking the next planning call', async () => {
    const plan = { scope: 'travel', tools: ['searchAttractions'] };
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'))
      .mockResolvedValueOnce(ollama(plan));
    const provider = new TravelLocalProvider();
    const turn = { ...input, preferences: {}, sources: [] };

    expect(await provider.compose(turn)).toBeNull();
    expect(await provider.compose(turn)).toBeNull();
    expect(await provider.plan(input)).toMatchObject({ value: plan });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not call an endpoint in disabled mode', async () => {
    process.env.AI_TRAVEL_CHAT_PROVIDER = 'disabled';
    const fetch = jest.spyOn(globalThis, 'fetch');
    expect(await new TravelLocalProvider().plan(input)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('LLM slot merge', () => {
  const today = '2026-12-13';

  it('does not turn the guest count into a room count', () => {
    const plan = planSchema.parse({
      scope: 'travel',
      tools: ['searchHotels'],
      update: { adults: 3, rooms: 3 },
    });
    const result = mergePlan('Tìm phòng ở Huế cho 3 người', {}, plan, today);
    expect(result.slots.adults).toBe(3);
    expect(result.slots.rooms).toBeUndefined();
  });

  it('keeps the shifted dates when the model repeats the old stay dates', () => {
    const prior = { checkIn: '2027-01-01', checkOut: '2027-01-03', adults: 3 };
    const plan = planSchema.parse({
      scope: 'travel',
      tools: ['searchHotels'],
      update: { checkIn: prior.checkIn, checkOut: prior.checkOut },
    });
    const result = mergePlan('Đổi sang tuần sau nhé', prior, plan, today);
    expect(result.slots).toMatchObject({
      checkIn: '2027-01-08',
      checkOut: '2027-01-10',
      adults: 3,
    });
    expect(result.conflict).toBe(false);
  });
  it('retains prior slots and keeps an unconfirmed guest count away from booking inputs', () => {
    const first = mergePlan(
      'Tui với bồ có 2 củ',
      { destination: 'Đà Nẵng' },
      planSchema.parse({
        scope: 'travel',
        tools: [],
        update: { adults: 2, budget: 2_000_000 },
        inferred: ['adults'],
      }),
      today,
    );
    expect(first.slots).toMatchObject({
      destination: 'Đà Nẵng',
      inferred: { adults: 2 },
      pendingBudget: 2_000_000,
    });
    expect(first.slots.adults).toBeUndefined();
    const second = mergePlan(
      'Bọn mình 2 người, ngân sách cho cả chuyến',
      first.slots,
      planSchema.parse({
        scope: 'travel',
        tools: [],
        update: { adults: 2, budgetType: 'trip' },
      }),
      today,
    );
    expect(second.slots).toMatchObject({
      destination: 'Đà Nẵng',
      adults: 2,
      tripBudget: 2_000_000,
    });
    expect(second.slots.inferred).toBeUndefined();
  });

  it('rejects impossible dates without replacing confirmed stay details', () => {
    const prior = { checkIn: '2026-12-23', checkOut: '2026-12-25' };
    expect(
      mergePlan(
        'Đổi sang ngày 2026-12-30, trả phòng 2026-12-29',
        prior,
        planSchema.parse({
          scope: 'travel',
          tools: ['checkAvailability'],
          update: { checkIn: '2026-12-30', checkOut: '2026-12-29' },
        }),
        today,
      ),
    ).toEqual({ slots: prior, conflict: true });
  });

  it('clears filters when the user retracts them', () => {
    expect(
      mergePlan(
        'bỏ yêu cầu tiện nghi',
        { destination: 'Huế', amenities: ['Bữa sáng'] },
        planSchema.parse({
          scope: 'travel',
          tools: ['searchHotels'],
          update: {},
          clear: ['amenities'],
        }),
        today,
      ).slots,
    ).toMatchObject({ destination: 'Huế' });
  });

  it('keeps an explicit stay duration and beach preference when the model omits or misreads them', () => {
    const base = { destination: 'Đà Nẵng', pendingBudget: 3_000_000 };
    const plan = planSchema.parse({
      scope: 'travel',
      tools: ['searchHotels'],
      update: { stayNights: 3 },
    });
    const location = mergePlan(
      'Muốn gần biển.',
      base,
      planSchema.parse({ scope: 'travel', tools: [] }),
      today,
    );
    const stay = mergePlan('Ở lại hai đêm.', location.slots, plan, today);
    expect(stay.slots).toMatchObject({
      destination: 'Đà Nẵng',
      pendingBudget: 3_000_000,
      locationPreference: 'gần biển',
      stayNights: 2,
    });
  });

  it('keeps model defaults and source preferences out of a confirmed stay', () => {
    const plan = planSchema.parse({
      scope: 'travel',
      tools: ['searchAttractions'],
      update: {
        adults: 1,
        stayNights: 1,
        budget: 300_000,
        dietaryPreferences: ['đậu phộng'],
        travelStyle: ['thiên nhiên'],
      },
      inferred: ['travelStyle'],
    });
    const { slots } = mergePlan(
      'Mình thích thiên nhiên nhưng ngại leo núi.',
      { destination: 'Huế' },
      plan,
      today,
    );
    expect(slots).toMatchObject({
      destination: 'Huế',
      travelStyle: ['thiên nhiên'],
    });
    expect(slots.stayNights).toBeUndefined();
    expect(slots.adults).toBeUndefined();
    expect(slots.pendingBudget).toBeUndefined();
    expect(slots.dietaryPreferences).toBeUndefined();
  });
});
