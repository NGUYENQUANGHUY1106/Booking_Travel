import { ControlPressable } from '@/components/control';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal } from '@/components/feedback';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { InfoCard, OwnerButton, OwnerScaffold } from '../components/owner-ui';
import { ownerScreenHref } from '../navigation/routes';
import { ownerColors } from '../styles/tokens';
import { useTravelerStore } from '@/features/traveler/store';
import { absoluteMediaUrl, ownerHotelApi, ownerHotelKey, ownerHotelListKey, useOwnerHotel } from './api';
import { invalidateOwnerDashboard } from '../dashboard/model';
import { ownerRoomApi, ownerRoomKey, ownerRoomMediaKey, useOwnerRoomMedia, useOwnerRooms, useRoomCatalog, type BedConfiguration, type RoomCatalogOption, type RoomChanges } from './room-api';
import { HotelGallery } from './HotelGallery';
import { WizardField, WizardNotice } from './wizard-ui';
import { clearRoomWebDraft, loadRoomWebDraft, saveRoomWebDraft } from './room-web-draft.web';

type Draft = {
  classCode: string; viewCode: string; beds: BedConfiguration[]; name: string; code: string;
  legacyBed: string; area: string; adults: string; children: string; quantity: string; price: string;
  amenities: string[];
  ownName: boolean; ownCode: boolean;
};
const EMPTY: Draft = { classCode: '', viewCode: 'NONE', beds: [], name: '', code: '', legacyBed: '',
  area: '', adults: '', children: '0', quantity: '', price: '', amenities: [], ownName: false, ownCode: false };
const BED_PRESETS: { label: string; beds: BedConfiguration[] }[] = [
  { label: '1 King', beds: [{ bedType: 'KING', quantity: 1 }] },
  { label: '2 King', beds: [{ bedType: 'KING', quantity: 2 }] },
  { label: '1 Queen', beds: [{ bedType: 'QUEEN', quantity: 1 }] },
  { label: '2 Queen', beds: [{ bedType: 'QUEEN', quantity: 2 }] },
  { label: '1 Single', beds: [{ bedType: 'SINGLE', quantity: 1 }] },
  { label: '2 Single', beds: [{ bedType: 'SINGLE', quantity: 2 }] },
  { label: '3 Single', beds: [{ bedType: 'SINGLE', quantity: 3 }] },
  { label: '1 Double', beds: [{ bedType: 'DOUBLE', quantity: 1 }] },
  { label: '2 Double', beds: [{ bedType: 'DOUBLE', quantity: 2 }] },
  { label: 'King + Single', beds: [{ bedType: 'KING', quantity: 1 }, { bedType: 'SINGLE', quantity: 1 }] },
  { label: 'Double + Single', beds: [{ bedType: 'DOUBLE', quantity: 1 }, { bedType: 'SINGLE', quantity: 1 }] },
  { label: 'Queen + Single', beds: [{ bedType: 'QUEEN', quantity: 1 }, { bedType: 'SINGLE', quantity: 1 }] },
  { label: '1 Bunk Bed', beds: [{ bedType: 'BUNK', quantity: 1 }] },
  { label: '2 Bunk Bed', beds: [{ bedType: 'BUNK', quantity: 2 }] },
  { label: 'Sofa Bed', beds: [{ bedType: 'SOFA', quantity: 1 }] },
  { label: 'King + Sofa', beds: [{ bedType: 'KING', quantity: 1 }, { bedType: 'SOFA', quantity: 1 }] },
  { label: '2 Queen + Sofa', beds: [{ bedType: 'QUEEN', quantity: 2 }, { bedType: 'SOFA', quantity: 1 }] },
  { label: 'Futon', beds: [{ bedType: 'FUTON', quantity: 1 }] },
  { label: 'Khác', beds: [{ bedType: 'OTHER', quantity: 1 }] },
];
const money = (value: number) => value.toLocaleString('vi-VN');
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const STEPS = ['Thông tin phòng', 'Sức chứa & tiện ích', 'Giá & số phòng', 'Ảnh phòng', 'Kiểm tra & lưu'] as const;

function Options({ title, items, visible, close, select }: { title: string; items: RoomCatalogOption[]; visible: boolean; close: () => void; select: (code: string) => void }) {
  const [search, setSearch] = useState('');
  const filtered = items.filter((item) => plain(item.label).includes(plain(search)) || plain(item.code).includes(plain(search)));
  return <Modal accessibilityLabel={title} visible={visible} transparent animationType="slide" onRequestClose={close}><View style={styles.backdrop}><View style={styles.sheet}>
    <Text style={styles.title}>{title}</Text>
    <TextInput accessibilityLabel={`Tìm ${title.toLowerCase()}`} style={styles.input} value={search} onChangeText={setSearch} placeholder="Tìm lựa chọn..." placeholderTextColor={ownerColors.muted} />
    <ScrollView keyboardShouldPersistTaps="handled">{filtered.map((item, index) => <View key={item.code}>
      {item.group && (index === 0 || filtered[index - 1].group !== item.group) ? <Text style={styles.group}>{item.group}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={item.label} style={styles.option} onPress={() => { select(item.code); setSearch(''); close(); }}><Text style={styles.text}>{item.label}</Text></Pressable>
    </View>)}
    {!filtered.length ? <Text style={styles.muted}>Không tìm thấy lựa chọn.</Text> : null}</ScrollView>
    <OwnerButton label="Đóng" secondary onPress={close} />
  </View></View></Modal>;
}

function Chips({ values, value, change, format }: { values: string[]; value: string; change: (value: string) => void; format?: (value: string) => string }) {
  return <View style={styles.chips}>{values.map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === value }} onPress={() => change(item)} style={[styles.chip, item === value && styles.chipActive]}>
    <Text style={[styles.chipText, item === value && styles.chipTextActive]}>{format?.(item) ?? item}</Text>
  </Pressable>)}</View>;
}

export function OwnerHotelRoomCreateScreen({ hotelId, roomId, returnTo = 'hotel-review' }: { hotelId?: string; roomId?: string; returnTo?: 'hotel-review' | 'rooms' }) {
  const session = useTravelerStore((state) => state.session);
  const userId = session?.mode === 'api' && session.role === 'HOTEL_OWNER' ? session.userId : undefined;
  const hotel = useOwnerHotel(userId, hotelId);
  const rooms = useOwnerRooms(userId, hotelId);
  const catalog = useRoomCatalog();
  const amenities = useQuery({ queryKey: ['owner-hotel-amenities-catalog'], queryFn: ownerHotelApi.catalog, enabled: Boolean(userId), staleTime: 60_000 });
  const client = useQueryClient();
  const loaded = useRef('');
  const persistQueue = useRef<Promise<void>>(Promise.resolve());
  const persistFailed = useRef(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [restoredKey, setRestoredKey] = useState<string | null>(null);
  const [createdRoomId, setCreatedRoomId] = useState<string | null>(null);
  const [stagedAssets, setStagedAssets] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const pendingMediaRef = useRef<string | null>(null);
  const effectiveRoomId = roomId ?? createdRoomId ?? undefined;
  const room = effectiveRoomId ? rooms.data?.find((item) => item.id === effectiveRoomId) : undefined;
  const media = useOwnerRoomMedia(userId, hotelId, effectiveRoomId);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<{ kind: 'class' | 'view' | 'bed'; index?: number } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingMedia, setPendingMedia] = useState<string | null>(null);
  const [failedAsset, setFailedAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  useEffect(() => {
    const key = `${userId}:${hotelId}:${roomId ?? 'new'}`;
    if (loaded.current === key || (roomId && !room)) return;
    loaded.current = key;
    const initial: Draft = room ? {
      classCode: room.classCode ?? '', viewCode: room.viewCode ?? 'NONE',
      beds: Array.isArray(room.bedConfigurations) ? room.bedConfigurations : [],
      name: room.name, code: room.type, legacyBed: room.bedInfo, area: room.areaM2 ?? '',
      adults: String(room.capacityAdults), children: String(room.capacityChildren),
      quantity: String(room.quantity), price: String(room.basePrice), amenities: room.amenities, ownName: true, ownCode: true,
    } : EMPTY;
    let cancelled = false;
    void loadRoomWebDraft<Draft>(key).then((saved) => {
      if (cancelled) return;
      setDraft(saved?.form ?? initial);
      setStep(saved?.step ?? 0);
      setFurthestStep(saved?.furthestStep ?? 0);
      setCreatedRoomId(saved?.createdRoomId ?? null);
      setStagedAssets(saved?.files.map((file) => ({ uri: URL.createObjectURL(file), file, fileName: file.name, fileSize: file.size, mimeType: file.type, width: 0, height: 0 })) ?? []);
      setDirty(Boolean(saved));
      setError('');
      setRestoredKey(key);
    }).catch(() => {
      if (cancelled) return;
      setDraft(initial);
      setDirty(false);
      setRestoredKey(key);
    });
    return () => { cancelled = true; };
  }, [userId, hotelId, roomId, room]);

  useEffect(() => {
    const key = `${userId}:${hotelId}:${roomId ?? 'new'}`;
    if (restoredKey !== key || !userId || !hotelId) return;
    const snapshot = { form: draft, step, furthestStep, createdRoomId, files: stagedAssets.flatMap((asset) => asset.file ? [asset.file] : []) };
    persistQueue.current = persistQueue.current.then(() => saveRoomWebDraft(key, snapshot)).catch(() => {
      if (!persistFailed.current) {
        persistFailed.current = true;
        setError('Trình duyệt không lưu được bản nháp. Hãy giữ trang mở và thử lại.');
      }
    });
  }, [draft, step, furthestStep, createdRoomId, stagedAssets, restoredKey, userId, hotelId, roomId]);

  const change = (partial: Partial<Draft>) => { setDraft((old) => ({ ...old, ...partial })); setDirty(true); setError(''); };
  const selectedClass = catalog.data?.classes.find((item) => item.code === draft.classCode);
  const selectedView = catalog.data?.views.find((item) => item.code === draft.viewCode);
  const nameSuggestion = draft.classCode && draft.classCode !== 'OTHER'
    ? `${selectedClass?.label ?? draft.classCode}${draft.viewCode !== 'NONE' ? ` ${selectedView?.label ?? ''}` : ''}`.trim() : '';
  const name = draft.ownName ? draft.name.trim() : nameSuggestion;
  const bedInfo = draft.beds.length
    ? draft.beds.map((bed) => `${bed.quantity} ${catalog.data?.beds.find((item) => item.code === bed.bedType)?.label ?? bed.bedType}`).join(' · ')
    : draft.legacyBed;
  const suggestion = [draft.classCode === 'OTHER' ? plain(name).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) : draft.classCode,
    draft.viewCode !== 'NONE' ? draft.viewCode : '', ...draft.beds.map((bed) => `${bed.quantity > 1 ? bed.quantity : ''}${bed.bedType}`)].filter(Boolean).join('-');
  const code = draft.ownCode ? draft.code.trim() : suggestion.toUpperCase();
  const price = Number(draft.price.replace(/[^0-9]/g, ''));
  const editable = hotel.data?.status === 'DRAFT' || hotel.data?.status === 'REJECTED' || hotel.data?.status === 'APPROVED';
  const destination = () => ownerScreenHref(returnTo, hotelId);
  const leave = () => {
    if (busy || uploading || pendingMedia) return setError('Hoàn tất hoặc xử lý ảnh đang tải trước khi rời form.');
    if (dirty || stagedAssets.length) setConfirmLeave(true);
    else router.replace(destination());
  };
  const mediaEditable = hotel.data?.status === 'DRAFT' || hotel.data?.status === 'REJECTED';
  const nextStep = () => {
    const adults = Number(draft.adults), children = Number(draft.children), quantity = Number(draft.quantity);
    const area = draft.area.trim() ? Number(draft.area.replace(',', '.')) : undefined;
    if (step === 0 && ((!room && !draft.classCode) || name.length < 2 || name.length > 120 || !/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(code) || code.length > 80))
      return setError('Chọn hạng phòng, tên và mã hợp lệ trước khi tiếp tục.');
    if (step === 1 && ((draft.classCode && !draft.beds.length) || bedInfo.trim().length < 2 || !Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0 || (!room && area === undefined) || (area !== undefined && (!Number.isFinite(area) || area < 1 || area > 9999)) || draft.beds.some((bed) => !Number.isInteger(bed.quantity) || bed.quantity < 1 || bed.quantity > 20)))
      return setError('Kiểm tra cấu hình giường, diện tích và sức chứa trước khi tiếp tục.');
    if (step === 2 && (!Number.isInteger(quantity) || quantity < 1 || !/^[\d.,\s]+$/.test(draft.price.trim()) || !Number.isSafeInteger(price)))
      return setError('Nhập số phòng và giá hợp lệ trước khi tiếp tục.');
    setError('');
    setStep(step + 1);
    setFurthestStep((previous) => Math.max(previous, step + 1));
  };
  const moveStaged = (index: number, direction: -1 | 1) => setStagedAssets((items) => {
    const moved = [...items], next = index + direction;
    if (next < 0 || next >= moved.length) return items;
    [moved[index], moved[next]] = [moved[next], moved[index]];
    setDirty(true);
    return moved;
  });
  const upload = async (asset: ImagePicker.ImagePickerAsset, targetRoomId = effectiveRoomId) => {
    if (!hotelId || !targetRoomId || !userId || uploading || !mediaEditable) return false;
    setUploading(true); setUploadProgress(0); setError(''); setFailedAsset(null); setPendingMedia(null);
    let reserved: string | null = null, uploaded = false;
    try {
      await ownerRoomApi.uploadImage(hotelId, targetRoomId, asset, setUploadProgress, (id) => { reserved = id; }, () => { uploaded = true; });
      await client.invalidateQueries({ queryKey: ownerRoomMediaKey(userId, hotelId, targetRoomId) });
      await client.invalidateQueries({ queryKey: ownerHotelKey(userId, hotelId) });
      setUploadProgress(null);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không tải được ảnh phòng.');
      if (uploaded && reserved) { pendingMediaRef.current = reserved; setPendingMedia(reserved); }
      else setFailedAsset(asset);
      return false;
    } finally { setUploading(false); }
  };
  const chooseImage = async () => {
    const selected = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 1 });
    if (!selected.canceled) {
      if (!effectiveRoomId) { setStagedAssets((items) => [...items, ...selected.assets]); setDirty(true); }
      else for (const asset of selected.assets) { if (!await upload(asset)) break; }
    }
  };
  const finalizeAgain = async () => {
    if (!hotelId || !effectiveRoomId || !userId || !pendingMedia || uploading) return;
    setUploading(true); setError('');
    try {
      await ownerRoomApi.finalizeImage(hotelId, effectiveRoomId, pendingMedia);
      await client.invalidateQueries({ queryKey: ownerRoomMediaKey(userId, hotelId, effectiveRoomId) });
      await client.invalidateQueries({ queryKey: ownerHotelKey(userId, hotelId) });
      pendingMediaRef.current = null;
      setPendingMedia(null); setUploadProgress(null);
    } catch { setError('Chưa xác nhận được ảnh. Hãy thử lại.'); }
    finally { setUploading(false); }
  };
  const removeImage = async (mediaId: string) => {
    if (!hotelId || !effectiveRoomId || !userId || uploading) return;
    setUploading(true); setError('');
    try {
      await ownerRoomApi.removeImage(hotelId, effectiveRoomId, mediaId);
      await client.invalidateQueries({ queryKey: ownerRoomMediaKey(userId, hotelId, effectiveRoomId) });
      await client.invalidateQueries({ queryKey: ownerHotelKey(userId, hotelId) });
    } catch { setError('Chưa xóa được ảnh phòng.'); }
    finally { setUploading(false); }
  };

  const updateImages = async (mediaId: string, action: 'cover' | 'up' | 'down') => {
    if (!hotelId || !effectiveRoomId || !userId || uploading || !media.data) return;
    setUploading(true); setError('');
    try {
      const latest = await hotel.refetch();
      if (!latest.data) throw new Error('Không tải được phiên bản hồ sơ mới nhất.');
      if (action === 'cover')
        await ownerRoomApi.coverImage(hotelId, effectiveRoomId, mediaId, latest.data.profileVersion);
      else {
        const ordered = [...media.data].sort((a, b) => a.sortOrder - b.sortOrder);
        const index = ordered.findIndex((item) => item.id === mediaId);
        const adjacent = action === 'up' ? index - 1 : index + 1;
        if (index < 0 || adjacent < 0 || adjacent >= ordered.length) return;
        [ordered[index], ordered[adjacent]] = [ordered[adjacent], ordered[index]];
        await ownerRoomApi.orderImages(hotelId, effectiveRoomId, ordered.map((item) => item.id), latest.data.profileVersion);
      }
      await client.invalidateQueries({ queryKey: ownerRoomMediaKey(userId, hotelId, effectiveRoomId) });
      await client.invalidateQueries({ queryKey: ownerHotelKey(userId, hotelId) });
    } catch (cause) {
      setError(isAxiosError(cause) && cause.response?.status === 409
        ? 'Ảnh hoặc hồ sơ đã thay đổi. Tải lại danh sách ảnh rồi thử lại.'
        : 'Chưa cập nhật được ảnh phòng.');
    } finally { setUploading(false); }
  };

  const submit = async () => {
    if (busy || uploading || pendingMedia || !editable || !hotelId || !userId) return;
    const adults = Number(draft.adults), children = Number(draft.children), quantity = Number(draft.quantity);
    const area = draft.area.trim() ? Number(draft.area.replace(',', '.')) : undefined;
    if ((!room && !draft.classCode) || (draft.classCode && !draft.beds.length) || (draft.classCode === 'OTHER' && !draft.ownName) ||
      name.length < 2 || name.length > 120 || !/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(code) || code.length > 80 || bedInfo.trim().length < 2 ||
      !Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0 ||
      !Number.isInteger(quantity) || quantity < 1 || !/^[\d.,\s]+$/.test(draft.price.trim()) || !Number.isSafeInteger(price) ||
      (!room && area === undefined) ||
      (area !== undefined && (!Number.isFinite(area) || area < 1 || area > 9999)) ||
      draft.beds.some((bed) => !Number.isInteger(bed.quantity) || bed.quantity < 1 || bed.quantity > 20)) {
      setError('Chọn hạng phòng và giường; nhập tên, mã, sức chứa, diện tích, số phòng và giá hợp lệ.'); return;
    }
    const payload: RoomChanges = {
      name, type: code, bedInfo, capacityAdults: adults, capacityChildren: children, quantity,
      basePrice: price, currency: 'VND', ...(area !== undefined ? { areaM2: area } : {}),
      amenities: draft.amenities,
      ...(draft.classCode ? { classCode: draft.classCode, viewCode: draft.viewCode } : {}),
      ...(draft.beds.length ? { bedConfigurations: draft.beds } : {}),
    };
    setBusy(true); setError('');
    try {
      let savedRoomId = room?.id ?? createdRoomId;
      if (room) {
        const changes: Partial<RoomChanges> = {};
        if (payload.name !== room.name) changes.name = payload.name;
        if (payload.type !== room.type) changes.type = payload.type;
        if (payload.bedInfo !== room.bedInfo) changes.bedInfo = payload.bedInfo;
        if (payload.classCode && payload.classCode !== room.classCode) changes.classCode = payload.classCode;
        if (payload.viewCode && payload.viewCode !== room.viewCode) changes.viewCode = payload.viewCode;
        if (payload.bedConfigurations && JSON.stringify(payload.bedConfigurations) !== JSON.stringify(room.bedConfigurations)) changes.bedConfigurations = payload.bedConfigurations;
        if (payload.areaM2 !== undefined && payload.areaM2 !== Number(room.areaM2)) changes.areaM2 = payload.areaM2;
        if (payload.capacityAdults !== room.capacityAdults) changes.capacityAdults = payload.capacityAdults;
        if (payload.capacityChildren !== room.capacityChildren) changes.capacityChildren = payload.capacityChildren;
        if (payload.quantity !== room.quantity) changes.quantity = payload.quantity;
        if (payload.basePrice !== Number(room.basePrice)) changes.basePrice = payload.basePrice;
        if (JSON.stringify(payload.amenities) !== JSON.stringify(room.amenities)) changes.amenities = payload.amenities;
        if (Object.keys(changes).length) await ownerRoomApi.update(room.id, room.revision, changes);
      } else if (!createdRoomId) {
        const created = await ownerRoomApi.create(hotelId, payload);
        savedRoomId = created.id;
        setCreatedRoomId(created.id);
        await client.invalidateQueries({ queryKey: ownerRoomKey(userId, hotelId) });
      }
      if (!savedRoomId) throw new Error('Không xác định được hạng phòng vừa tạo.');
      for (const asset of stagedAssets) {
        if (!await upload(asset, savedRoomId)) {
          if (pendingMediaRef.current) setStagedAssets((items) => items.slice(1));
          throw new Error('Ảnh phòng chưa tải xong. Hãy thử lại trên hạng phòng vừa tạo.');
        }
        setStagedAssets((items) => items.slice(1));
      }
      await client.invalidateQueries({ queryKey: ownerRoomKey(userId, hotelId) });
      await client.invalidateQueries({ queryKey: ownerHotelKey(userId, hotelId) });
      await client.invalidateQueries({ queryKey: ownerHotelListKey(userId) });
      await invalidateOwnerDashboard(client, userId);
      setRestoredKey(null);
      await persistQueue.current;
      await clearRoomWebDraft(`${userId}:${hotelId}:${roomId ?? 'new'}`).catch(() => undefined);
      setDirty(false); router.replace(destination());
    } catch (cause) {
      setError(cause instanceof Error && cause.message.startsWith('Ảnh phòng chưa tải') ? cause.message : isAxiosError(cause) && cause.response?.status === 409
        ? 'Hạng phòng đã thay đổi, mã bị trùng hoặc số phòng thấp hơn booking. Tải lại dữ liệu rồi kiểm tra trước khi lưu.'
        : isAxiosError(cause) && [401, 403, 404].includes(cause.response?.status ?? 0)
          ? 'Bạn không còn quyền sửa hạng phòng này.'
          : 'Chưa lưu được hạng phòng. Kiểm tra dữ liệu và mạng rồi thử lại.');
    } finally { setBusy(false); }
  };

  const title = roomId ? 'Sửa hạng phòng' : 'Thêm hạng phòng';
  if (!hotelId || !userId) return <OwnerScaffold title={title} testID="OWN-UI-14"><WizardNotice title="Chưa chọn chỗ ở" body="Mở hồ sơ từ Chỗ ở của tôi." actionLabel="Chỗ ở của tôi" onAction={() => router.replace('/hotel-owner/hotels')} /></OwnerScaffold>;
  if (hotel.isPending || rooms.isPending || catalog.isPending) return <OwnerScaffold title={title} testID="OWN-UI-14"><ActivityIndicator color={ownerColors.primary} /></OwnerScaffold>;
  if (!hotel.data || !rooms.data || (roomId && !room)) return <OwnerScaffold title={title} testID="OWN-UI-14"><WizardNotice title="Không tải được hạng phòng" body="Kiểm tra mạng hoặc quyền truy cập." error actionLabel="Thử lại" onAction={() => { void hotel.refetch(); void rooms.refetch(); }} /></OwnerScaffold>;
  if (!catalog.data) return <OwnerScaffold title={title} testID="OWN-UI-14"><WizardNotice title="Không tải được danh mục" body="Kiểm tra mạng rồi tải lại." error actionLabel="Thử lại" onAction={() => void catalog.refetch()} /></OwnerScaffold>;

  const options = sheet?.kind === 'class' ? catalog.data.classes : sheet?.kind === 'view' ? catalog.data.views : catalog.data.beds;
  const choose = (value: string) => {
    if (sheet?.kind === 'class') change({ classCode: value });
    if (sheet?.kind === 'view') change({ viewCode: value });
    if (sheet?.kind === 'bed') {
      const beds = [...draft.beds], index = sheet.index ?? 0;
      beds[index] = { bedType: value, quantity: beds[index]?.quantity ?? 1 };
      change({ beds });
    }
  };

  return <OwnerScaffold title={title} testID="OWN-UI-14" footer={editable ? <View style={styles.footerActions}>
    <View style={styles.footerButton}><OwnerButton label="Quay lại" secondary disabled={busy || uploading} onPress={step > 0 ? () => { setStep(step - 1); setError(''); } : leave} /></View>
    <View style={styles.footerButton}><OwnerButton label={step === STEPS.length - 1 ? busy ? 'Đang lưu...' : pendingMedia ? 'Xác nhận ảnh trước' : 'Hoàn tất' : 'Tiếp tục'} disabled={busy || uploading || Boolean(pendingMedia)} onPress={step === STEPS.length - 1 ? () => void submit() : nextStep} /></View>
  </View> : undefined} footerPadding={108}>
    <View style={styles.stepper} accessibilityLabel={`Bước ${step + 1} trên ${STEPS.length}: ${STEPS[step]}`}>
      {STEPS.map((label, index) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Bước ${index + 1}: ${label}`} accessibilityState={{ selected: index === step, disabled: index > furthestStep }} disabled={index > furthestStep || busy || uploading} onPress={() => { setStep(index); setError(''); }} style={[styles.stepChip, index === step && styles.stepChipActive]}>
        <Text style={[styles.stepText, index === step && styles.stepTextActive]}>{index + 1}. {label}</Text>
      </Pressable>)}
    </View>
    <Text style={styles.stepHeading}>{STEPS[step]}</Text>
    {step === 0 ? <>
    <OwnerButton label={returnTo === 'hotel-review' ? '‹ Quay lại kiểm tra' : '‹ Về danh sách hạng phòng'} secondary onPress={leave} />
    {returnTo === 'hotel-review' ? <InfoCard><Text style={styles.title}>Hạng phòng tối thiểu</Text><Text style={styles.muted}>Một hạng phòng có thể gồm nhiều phòng cùng loại. Chỉ bản ghi đã lưu mới được tính vào điều kiện gửi duyệt.</Text></InfoCard> : null}
    {!editable ? <WizardNotice title="Chỉ xem" body="Trạng thái chỗ ở hiện tại chưa cho sửa phòng." /> : null}
    <InfoCard style={styles.preview}>
      <Text style={styles.previewTitle}>{name || 'Tên hạng phòng dự kiến'}</Text>
      <Text style={styles.muted}>{[draft.area ? `${draft.area} m²` : null, bedInfo || null, draft.adults ? `${draft.adults} người lớn` : null, draft.children !== '0' ? `${draft.children} trẻ em` : null, draft.viewCode !== 'NONE' ? selectedView?.label : null].filter(Boolean).join(' · ') || 'Chọn hạng, hướng nhìn và giường'}</Text>
      <Text style={styles.muted}>Mã: {code || '—'} · {draft.quantity || '—'} phòng cùng hạng</Text>
      <Text style={styles.price}>{draft.price ? `${money(price)} ₫ / đêm` : 'Chưa có giá cơ bản'}</Text>
    </InfoCard>
    <Text style={styles.label}>Hạng phòng *</Text>
    <OwnerButton label={selectedClass?.label ?? (room ? `Cấu hình cũ: ${room.name}` : 'Chọn hạng phòng')} secondary onPress={() => setSheet({ kind: 'class' })} />
    <Text style={styles.label}>Hướng nhìn</Text>
    <OwnerButton label={selectedView?.label ?? 'Chọn hướng nhìn'} secondary onPress={() => setSheet({ kind: 'view' })} />
    <WizardField label="Tên hiển thị" value={name} onChange={(value) => change({ name: value, ownName: true })} placeholder="Tên hạng phòng" />
    <WizardField label="Mã loại phòng" value={code} onChange={(value) => change({ code: value.toUpperCase(), ownCode: true })} placeholder="DLX-SEA-KING" />
    <Text style={styles.muted}>Mã gợi ý được server kiểm tra trùng trong chỗ ở này trước khi lưu.</Text>
    </> : null}
    {step === 1 ? <>
    <Text style={styles.label}>Cấu hình giường *</Text>
    {draft.beds.map((bed, index) => <View key={index} style={styles.bedRow}>
      <View style={styles.bedChoice}><OwnerButton label={catalog.data.beds.find((item) => item.code === bed.bedType)?.label ?? 'Chọn giường'} secondary onPress={() => setSheet({ kind: 'bed', index })} /></View>
      <TextInput accessibilityLabel={`Số lượng giường ${index + 1}`} keyboardType="number-pad" value={String(bed.quantity || '')} onChangeText={(value) => { const beds = [...draft.beds]; beds[index] = { ...bed, quantity: Number(value) }; change({ beds }); }} style={styles.bedCount} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Xóa giường ${index + 1}`} onPress={() => change({ beds: draft.beds.filter((_, i) => i !== index) })} style={styles.remove}><Text style={styles.removeText}>×</Text></Pressable>
    </View>)}
    {room && !draft.beds.length ? <WizardField label="Thông tin giường cũ" value={draft.legacyBed} onChange={(value) => change({ legacyBed: value })} /> : null}
    <OwnerButton label="+ Thêm loại giường" secondary onPress={() => change({ beds: [...draft.beds, { bedType: 'SINGLE', quantity: 1 }] })} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bedPresets}>{BED_PRESETS.map((preset) => <Pressable key={preset.label} accessibilityRole="button" onPress={() => change({ beds: preset.beds.map((item) => ({ ...item })) })} style={styles.chip}><Text style={styles.chipText}>{preset.label}</Text></Pressable>)}</ScrollView>
    <WizardField label="Diện tích (m²)" value={draft.area} onChange={(value) => change({ area: value })} keyboardType="decimal-pad" placeholder="Ví dụ: 32" />
    <Text style={styles.label}>Tiện ích trong phòng</Text>
    {amenities.isPending ? <ActivityIndicator color={ownerColors.primary} /> : null}
    {amenities.isError ? <Text style={styles.error}>Không tải được danh mục tiện ích.</Text> : null}
    <View style={styles.chips}>{amenities.data?.map((item) => <ControlPressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: draft.amenities.includes(item.id) }} onPress={() => change({ amenities: draft.amenities.includes(item.id) ? draft.amenities.filter((id) => id !== item.id) : [...draft.amenities, item.id] })} style={[styles.chip, draft.amenities.includes(item.id) && styles.chipActive]}>
      <Text style={[styles.chipText, draft.amenities.includes(item.id) && styles.chipTextActive]}>{item.name}</Text>
    </ControlPressable>)}</View>
    {draft.amenities.filter((id) => !amenities.data?.some((item) => item.id === id)).map((id) => <Text key={id} style={styles.muted}>Tiện ích cũ: {id}</Text>)}
    <WizardField label="Số khách người lớn" value={draft.adults} onChange={(value) => change({ adults: value })} keyboardType="decimal-pad" />
    <Chips values={['1', '2', '3', '4', '6', '12']} value={draft.adults} change={(value) => change({ adults: value })} />
    <WizardField label="Số trẻ em" value={draft.children} onChange={(value) => change({ children: value })} keyboardType="decimal-pad" />
    <Chips values={['0', '1', '2', '4', '10']} value={draft.children} change={(value) => change({ children: value })} />
    </> : null}
    {step === 2 ? <>
    <WizardField label="Tổng số phòng cùng hạng" value={draft.quantity} onChange={(value) => change({ quantity: value })} keyboardType="decimal-pad" />
    <Chips values={['1', '2', '5', '10', '20']} value={draft.quantity} change={(value) => change({ quantity: value })} />
    <WizardField label="Giá cơ bản (VND / đêm)" value={draft.price} onChange={(value) => change({ price: value })} keyboardType="decimal-pad" placeholder="Ví dụ: 1450000" />
    <Chips values={['300000', '500000', '750000', '1000000', '1450000', '2000000', '3000000', '5000000', '10000000']} value={draft.price} change={(value) => change({ price: value })} format={(value) => `${money(Number(value))} ₫`} />
    </> : null}
    {step === 3 ? <>
    <Text style={styles.muted}>Chọn ảnh rõ nét của hạng phòng. Ảnh đầu tiên sẽ là ảnh đại diện khi tạo phòng.</Text>
    <Text style={styles.label}>Ảnh của hạng phòng</Text>
    {!effectiveRoomId ? <Text style={styles.muted}>Có thể chọn nhiều ảnh trước khi lưu. Ảnh sẽ tải lên sau khi hạng phòng được tạo; ảnh phòng không vào gallery chỗ ở.</Text> : null}
    {!stagedAssets.length && !media.data?.length ? <Text style={styles.muted}>Chưa có ảnh phòng.</Text> : null}
    {stagedAssets.length ? <View style={styles.pickButton}><OwnerButton label={`Xem tất cả ${stagedAssets.length} ảnh đã chọn`} secondary onPress={() => setPreviewIndex(0)} /></View> : null}
    {stagedAssets.map((asset, index) => <View key={`${asset.uri}-${index}`} style={styles.imageRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xem ảnh chờ tải ${index + 1}`} onPress={() => setPreviewIndex(index)}><Image source={{ uri: asset.uri }} style={styles.imageThumb} resizeMode="cover" /></Pressable>
      <View style={styles.imageAction}>
        <Text style={styles.muted}>Ảnh chờ tải {index + 1}/{stagedAssets.length}{index === 0 ? ' · Ảnh đại diện' : ''}</Text>
        <View style={styles.mediaActions}>
          {index > 0 ? <View style={styles.mediaButton}><OwnerButton label="Đặt làm ảnh đại diện" secondary onPress={() => { setStagedAssets((items) => [items[index], ...items.filter((_, i) => i !== index)]); setDirty(true); }} /></View> : null}
          <View style={styles.mediaButton}><OwnerButton label="‹ Trước" secondary disabled={index === 0} onPress={() => moveStaged(index, -1)} /></View>
          <View style={styles.mediaButton}><OwnerButton label="Sau ›" secondary disabled={index === stagedAssets.length - 1} onPress={() => moveStaged(index, 1)} /></View>
          <View style={styles.mediaButton}><OwnerButton label="Xóa ảnh" danger onPress={() => { setStagedAssets((items) => items.filter((_, i) => i !== index)); setDirty(true); }} /></View>
        </View>
      </View>
    </View>)}
    {effectiveRoomId && media.isPending ? <ActivityIndicator color={ownerColors.primary} /> : null}
    {effectiveRoomId && media.isError ? <WizardNotice title="Không tải được ảnh phòng" body="Thử tải lại ảnh của hạng phòng." error actionLabel="Tải lại" onAction={() => void media.refetch()} /> : null}
    {effectiveRoomId && media.data ? <HotelGallery images={media.data} onExpired={() => void media.refetch()} /> : null}
    {effectiveRoomId && media.data?.map((item, index) => <View key={item.id} style={styles.imageRow}>
      <Image source={{ uri: absoluteMediaUrl(item.url) }} style={styles.imageThumb} resizeMode="cover" />
      <View style={styles.imageAction}>
        <Text style={styles.muted}>Ảnh {index + 1}/{media.data.length}{item.isCover ? ' · Ảnh đại diện' : ''}</Text>
        {mediaEditable ? <>
          <View style={styles.mediaActions}>
            {!item.isCover ? <View style={styles.mediaButton}><OwnerButton label="Đặt làm ảnh đại diện" secondary disabled={uploading} onPress={() => void updateImages(item.id, 'cover')} /></View> : null}
            <View style={styles.mediaButton}><OwnerButton label="‹ Trước" secondary disabled={uploading || index === 0} onPress={() => void updateImages(item.id, 'up')} /></View>
            <View style={styles.mediaButton}><OwnerButton label="Sau ›" secondary disabled={uploading || index === media.data.length - 1} onPress={() => void updateImages(item.id, 'down')} /></View>
            <View style={styles.mediaButton}><OwnerButton label="Xóa ảnh" danger disabled={uploading} onPress={() => void removeImage(item.id)} /></View>
          </View>
        </> : null}
      </View>
    </View>)}
    {mediaEditable ? <View style={styles.pickButton}><OwnerButton label={uploading ? 'Đang tải ảnh...' : 'Chọn nhiều ảnh phòng'} secondary disabled={uploading || busy} onPress={() => void chooseImage()} /></View> : null}
    {uploadProgress !== null ? <View><Text style={styles.muted}>Đang tải ảnh phòng: {uploadProgress}%</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${uploadProgress}%` }]} /></View></View> : null}
    {failedAsset && !stagedAssets.length ? <WizardNotice title="Ảnh tải lỗi" body="Ảnh chưa được lưu. Thử tải lại hoặc bỏ ảnh lỗi." actionLabel="Thử tải lại" onAction={() => void upload(failedAsset)} /> : null}
    {failedAsset && !stagedAssets.length ? <OwnerButton label="Bỏ ảnh lỗi" secondary onPress={() => { setFailedAsset(null); setUploadProgress(null); }} /> : null}
    {pendingMedia ? <WizardNotice title="Ảnh chưa xác nhận" body="Ảnh đã tải lên nhưng cần xác nhận để xuất hiện trong hạng phòng." actionLabel="Xác nhận lại ảnh" onAction={() => void finalizeAgain()} /> : null}
    </> : null}
    {step === 4 ? <InfoCard>
      <Text style={styles.title}>Xem lại hạng phòng</Text>
      <Text style={styles.text}>{name} · {code}</Text>
      <Text style={styles.muted}>{bedInfo} · {draft.adults} người lớn · {draft.children} trẻ em</Text>
      <Text style={styles.muted}>{draft.quantity} phòng · {money(price)} ₫ / đêm</Text>
      <Text style={styles.muted}>{(media.data?.length ?? 0) + stagedAssets.length} ảnh phòng{stagedAssets.length ? ` · ${stagedAssets.length} ảnh chờ tải` : ''}</Text>
      <Text style={styles.muted}>Chỉ lưu lên server khi bạn bấm Hoàn tất.</Text>
    </InfoCard> : null}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    <Options title={sheet?.kind === 'class' ? 'Chọn hạng phòng' : sheet?.kind === 'view' ? 'Chọn hướng nhìn' : 'Chọn loại giường'} items={options} visible={Boolean(sheet)} close={() => setSheet(null)} select={choose} />
    <Modal accessibilityLabel="Xem trước ảnh phòng" transparent visible={previewIndex !== null && stagedAssets.length > 0} animationType="fade" onRequestClose={() => setPreviewIndex(null)}>
      <View style={styles.previewBackdrop}><View style={styles.previewPanel}>
        <Text style={styles.title}>Ảnh {(previewIndex ?? 0) + 1}/{stagedAssets.length}{previewIndex === 0 ? ' · Ảnh đại diện' : ''}</Text>
        {stagedAssets[previewIndex ?? 0] ? <Image source={{ uri: stagedAssets[previewIndex ?? 0].uri }} style={styles.previewImage} resizeMode="contain" /> : null}
        <View style={styles.previewActions}>
          <View style={styles.footerButton}><OwnerButton label="‹ Trước" secondary disabled={!previewIndex} onPress={() => setPreviewIndex((index) => Math.max(0, (index ?? 0) - 1))} /></View>
          <View style={styles.footerButton}><OwnerButton label="Sau ›" secondary disabled={previewIndex === null || previewIndex >= stagedAssets.length - 1} onPress={() => setPreviewIndex((index) => Math.min(stagedAssets.length - 1, (index ?? 0) + 1))} /></View>
        </View>
        <OwnerButton label="Đóng" secondary onPress={() => setPreviewIndex(null)} />
      </View></View>
    </Modal>
    <Modal accessibilityLabel="Rời form hạng phòng?" transparent visible={confirmLeave} animationType="fade" onRequestClose={() => setConfirmLeave(false)}><View style={styles.backdrop}><InfoCard style={styles.confirm}><Text style={styles.title}>Rời form hạng phòng?</Text><Text style={styles.muted}>{createdRoomId ? 'Hạng phòng đã được tạo. Ảnh chưa tải xong sẽ không xuất hiện trong gallery.' : 'Các thay đổi trong form chưa được lưu lên server.'}</Text><OwnerButton label="Tiếp tục chỉnh sửa" secondary onPress={() => setConfirmLeave(false)} /><OwnerButton label="Rời form" danger onPress={() => { setConfirmLeave(false); router.replace(destination()); }} /></InfoCard></View></Modal>
  </OwnerScaffold>;
}

const styles = StyleSheet.create({
  title: { color: ownerColors.text, fontSize: 16, fontWeight: '700' },
  label: { color: ownerColors.text, fontSize: 14, fontWeight: '600' },
  muted: { color: ownerColors.muted, fontSize: 14, lineHeight: 20 },
  text: { color: ownerColors.text, fontSize: 15 },
  error: { color: ownerColors.danger, fontSize: 13 },
  preview: { gap: 8, borderWidth: 1, borderColor: ownerColors.border, borderRadius: 16 },
  previewTitle: { color: ownerColors.text, fontSize: 18, fontWeight: '700' },
  price: { color: ownerColors.primaryDark, fontSize: 18, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bedPresets: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: ownerColors.surface, borderWidth: 1, borderColor: ownerColors.border, borderRadius: 12 },
  chipActive: { backgroundColor: ownerColors.primarySoft, borderColor: ownerColors.primary },
  chipText: { color: ownerColors.text, fontSize: 13 },
  chipTextActive: { color: ownerColors.primaryDark, fontWeight: '700' },
  bedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bedChoice: { flex: 1, minWidth: 0 },
  bedCount: { width: 54, height: 44, borderWidth: 1, borderColor: ownerColors.border, borderRadius: 10, backgroundColor: ownerColors.surface, textAlign: 'center' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { color: ownerColors.danger, fontSize: 26 },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  imageThumb: { width: 90, height: 70, borderRadius: 8, backgroundColor: ownerColors.primarySoft },
  imageAction: { flex: 1, minWidth: 0, gap: 8 },
  mediaActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mediaButton: { minWidth: 110, maxWidth: 220 },
  pickButton: { alignSelf: 'flex-start', minWidth: 220 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: ownerColors.primarySoft, overflow: 'hidden', marginTop: 6 },
  progressFill: { height: '100%', backgroundColor: ownerColors.primary },
  footerActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, width: '100%' },
  footerButton: { width: '48%', maxWidth: 220 },
  stepper: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepChip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: ownerColors.border, backgroundColor: ownerColors.surface },
  stepChipActive: { borderColor: ownerColors.primary, backgroundColor: ownerColors.primarySoft },
  stepText: { color: ownerColors.muted, fontSize: 13 },
  stepTextActive: { color: ownerColors.primaryDark, fontWeight: '700' },
  stepHeading: { color: ownerColors.text, fontSize: 20, fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#11182799' },
  sheet: { maxHeight: '86%', gap: 12, backgroundColor: ownerColors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16 },
  input: { minHeight: 48, borderWidth: 1, borderColor: ownerColors.border, borderRadius: 12, paddingHorizontal: 12, color: ownerColors.text },
  group: { color: ownerColors.muted, fontWeight: '700', marginTop: 12 },
  option: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: ownerColors.border },
  confirm: { margin: 16, gap: 12 },
  previewBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#111827cc', padding: 16 },
  previewPanel: { width: '100%', maxWidth: 780, maxHeight: '95%', gap: 12, padding: 16, borderRadius: 16, backgroundColor: ownerColors.surface },
  previewImage: { width: '100%', height: 420, maxHeight: '65%' },
  previewActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
