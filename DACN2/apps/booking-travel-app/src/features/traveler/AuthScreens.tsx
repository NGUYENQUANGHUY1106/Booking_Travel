import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as Location from 'expo-location';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { AuthAction, AuthFrame } from '@/features/auth/AuthFrame';
import { ControlPressable, ValidationMessage } from '@/components/control';
import { color, radius, semantic, space, touchTarget, typography } from '@/theme';

import { isAdminDemoEnabled } from '@/features/admin/session';
import { authApi, getAuthErrorMessage, type UserRole } from '@/features/auth';

import { useTravelerStore } from './store';
import { colors } from './theme';
import { Button, Card, Chip, Field, T } from './ui';

export type AuthScreenId = 'splash' | 'onboarding' | 'role-entry' | 'welcome' | 'login' | 'register' | 'otp' | 'forgot' | 'reset' | 'profile-setup' | 'preferences-setup' | 'location-permission';

export function authRoute(id: AuthScreenId, params: Record<string, string> = {}) {
  router.push({ pathname: '/auth/[id]', params: { id, ...params } } as Href);
}

const TITLES: Record<AuthScreenId, string> = {
  splash: 'Chào mừng đến Booking Travel',
  onboarding: 'Khám phá dễ dàng',
  'role-entry': 'Tiếp tục hành trình',
  welcome: 'Chào mừng bạn',
  login: 'Đăng nhập',
  register: 'Tạo tài khoản',
  otp: 'Xác thực email',
  forgot: 'Quên mật khẩu',
  reset: 'Đặt lại mật khẩu',
  'profile-setup': 'Thiết lập hồ sơ',
  'preferences-setup': 'Sở thích du lịch',
  'location-permission': 'Cho phép truy cập vị trí',
};

type AuthField = 'email' | 'name' | 'password' | 'confirmPassword' | 'code' | 'terms';

const INTRO_IMAGES = [
  require('./assets/a83c5.png'),
  require('./assets/a6086.png'),
  require('./assets/b561a.png'),
] as const;

function IntroCard({ title = 'Khám phá hành trình của bạn', imageIndex = 0 }: { title?: string; imageIndex?: number }) {
  const image = INTRO_IMAGES[Math.min(Math.max(imageIndex, 0), INTRO_IMAGES.length - 1)];
  return (
    <View style={styles.intro}>
      <Image
        accessibilityLabel="Ảnh minh họa du lịch"
        resizeMode="cover"
        source={image}
        style={styles.introPhoto}
      />
      <Card>
        <T weight="semibold" style={{ fontSize: 16 }}>
          {title}
        </T>
        <T style={{ color: colors.gray, lineHeight: 20 }}>Đặt khách sạn tin cậy, tìm nơi ở phù hợp và lên kế hoạch thông minh cho chuyến đi.</T>
      </Card>
    </View>
  );
}

interface AuthScreenProps {
  id: AuthScreenId;
  resetSessionId?: string;
  verificationEmail?: string;
  otpDelivery?: string;
  verificationSessionId?: string;
}

export function AuthScreen({ id, resetSessionId, verificationEmail, verificationSessionId, otpDelivery }: AuthScreenProps) {
  const { returnTo, bookingId, reviewAction, hotelId, reviewId, registered } = useLocalSearchParams<{
    returnTo?: string;
    bookingId?: string;
    reviewAction?: string;
    reviewId?: string;
    hotelId?: string;
    registered?: string;
  }>();
  const adminDemoEnabled = __DEV__ && isAdminDemoEnabled(process.env.EXPO_PUBLIC_ENABLE_ADMIN_DEMO);
  const login = useTravelerStore((state) => state.login);
  const loginWithApiSession = useTravelerStore((state) => state.loginWithApiSession);
  const profile = useTravelerStore((state) => state.profile);
  const updateProfile = useTravelerStore((state) => state.updateProfile);
  const [email, setEmail] = useState(id === 'register' ? '' : (verificationEmail ?? profile.email ?? ''));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState(id === 'register' ? '' : (profile.name ?? ''));
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<{ message: string; field?: AuthField }>();
  const setError = (message: string, field?: AuthField) => setFeedback(message ? { message, field } : undefined);
  const fieldError = (field: AuthField) => feedback?.field === field ? feedback.message : undefined;
  const [showPassword, setShowPassword] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [registerAsOwner, setRegisterAsOwner] = useState(returnTo === '/owner-application');
  const [slide, setSlide] = useState(0);
  const [preferences, setPreferences] = useState(profile.preferences ?? []);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [registerBusy, setRegisterBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [activeVerificationSessionId, setActiveVerificationSessionId] = useState('');
  const [notice, setNotice] = useState('');
  const currentVerificationSessionId = activeVerificationSessionId || verificationSessionId || '';
  const currentResetSessionId = resetSessionId || '';

  const complete = (role: UserRole = 'USER') => {
    if (role !== 'ADMIN' && (returnTo === 'hotel-chat' || returnTo === 'hotel-review-helpful') && typeof hotelId === 'string' && hotelId) {
      router.replace({ pathname: '/user/screen/[id]', params: { id: 'hotel-detail', hotelId, ...(reviewId ? { reviewId } : {}) } });
      return;
    }
    if (role !== 'ADMIN' && returnTo === 'booking-review' && typeof bookingId === 'string' && bookingId) {
      router.replace({
        pathname: '/user/screen/[id]',
        params: { id: reviewAction === 'edit' ? 'edit-review' : 'write-review', bookingId },
      });
      return;
    }
    router.replace(role === 'ADMIN' ? '/admin' : role === 'HOTEL_OWNER' ? '/hotel-owner' : returnTo === '/owner-application' ? '/owner-application' : '/user');
  };
  const submitLogin = async () => {
    const identifier = email.trim();
    const loginPassword = password;
    if (identifier.length < 3) return setError('Vui lòng nhập email hoặc số điện thoại.', 'email');
    if (!loginPassword) return setError('Vui lòng nhập mật khẩu.', 'password');

    setError('');
    setLoginBusy(true);
    try {
      const response = await authApi.login({ identifier, password: loginPassword });
      const sessionEmail = response.user.email ?? identifier;
      loginWithApiSession({
        userId: response.user.id,
        email: sessionEmail,
        fullName: response.user.fullName,
        role: response.user.role,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
        sessionId: response.sessionId,
      });
      complete(response.user.role);
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'Không thể đăng nhập lúc này.'));
    } finally {
      setLoginBusy(false);
    }
  };
  const submitRegister = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedName = name.trim();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) return setError('Vui lòng nhập email hợp lệ.', 'email');
    if (normalizedName.length < 2) return setError('Họ và tên cần ít nhất 2 ký tự.', 'name');
    if (password.length < 8) return setError('Mật khẩu cần ít nhất 8 ký tự.', 'password');
    if (password !== confirmPassword) return setError('Mật khẩu xác nhận không khớp.', 'confirmPassword');
    if (!accepted) return setError('Bạn cần đồng ý điều khoản để đăng ký.', 'terms');

    setError('');
    setRegisterBusy(true);
    try {
      const response = await authApi.register({
        fullName: normalizedName,
        email: normalizedEmail,
        password,
        confirmPassword,
        acceptedTerms: accepted,
      });
      updateProfile({ name: normalizedName, email: normalizedEmail });
      if (response.verification === null) {
        router.replace({
          pathname: '/auth/[id]',
          params: { id: 'login', email: normalizedEmail, registered: registerAsOwner ? 'owner-requested' : '1' },
        });
        return;
      }
      authRoute('otp', {
        email: normalizedEmail,
        verificationSessionId: response.verification.verificationSessionId,
        otpDelivery: response.verification.deliveryStatus,
        ...(registerAsOwner ? { returnTo: '/owner-application' } : {}),
      });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'Không thể tạo tài khoản lúc này.'));
    } finally {
      setRegisterBusy(false);
    }
  };

  const submitOtp = async () => {
    if (!currentVerificationSessionId) {
      return setError('Không tìm thấy phiên xác thực. Vui lòng đăng ký lại.');
    }
    if (!/^\d{6}$/.test(code)) return setError('Vui lòng nhập đúng 6 chữ số OTP.', 'code');

    setError('');
    setNotice('');
    setVerifyBusy(true);
    try {
      await authApi.verify({
        verificationSessionId: currentVerificationSessionId,
        otp: code,
      });
      authRoute('login', { email: verificationEmail ?? profile.email, ...(returnTo === '/owner-application' ? { returnTo } : {}) });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'Không thể xác thực OTP lúc này.'));
    } finally {
      setVerifyBusy(false);
    }
  };

  const resendOtp = async () => {
    if (!currentVerificationSessionId) {
      return setError('Không tìm thấy phiên xác thực. Vui lòng đăng ký lại.');
    }

    setError('');
    setNotice('');
    setResendBusy(true);
    try {
      const response = await authApi.resendVerification(currentVerificationSessionId);
      setActiveVerificationSessionId(response.verification.verificationSessionId);
      setCode('');
      if (response.verification.deliveryStatus === 'FAILED') {
        setError('Chưa xác nhận được email đã gửi. Hãy kiểm tra hộp thư hoặc thử gửi lại sau.');
      } else {
        setNotice(response.verification.deliveryStatus === 'SENT'
          ? 'Đã gửi mã mới. Hãy kiểm tra hộp thư của bạn.'
          : 'Đã tạo mã mới. Hãy xem terminal backend nếu bạn đang kiểm thử local.');
      }
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'Không thể gửi lại OTP lúc này.'));
    } finally {
      setResendBusy(false);
    }
  };

  const submitForgotPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return setError('Vui lòng nhập email hợp lệ.', 'email');
    }

    setError('');
    setForgotBusy(true);
    try {
      const response = await authApi.forgotPassword({ identifier: normalizedEmail });
      authRoute('reset', {
        email: normalizedEmail,
        resetSessionId: response.reset.resetSessionId,
      });
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'Không thể gửi mã đặt lại mật khẩu lúc này.'));
    } finally {
      setForgotBusy(false);
    }
  };

  const submitPasswordReset = async () => {
    if (!currentResetSessionId) {
      return setError('Không tìm thấy phiên đặt lại mật khẩu. Vui lòng yêu cầu mã OTP mới.');
    }
    if (!/^\d{6}$/.test(code)) return setError('Vui lòng nhập đúng 6 chữ số OTP.', 'code');
    if (password.length < 8) return setError('Mật khẩu mới cần ít nhất 8 ký tự.', 'password');
    if (password !== confirmPassword) return setError('Mật khẩu xác nhận không khớp.', 'confirmPassword');

    setError('');
    setResetBusy(true);
    try {
      await authApi.resetPassword({
        resetSessionId: currentResetSessionId,
        otp: code,
        newPassword: password,
        confirmPassword,
      });
      router.replace({
        pathname: '/auth/[id]',
        params: { id: 'login', email: verificationEmail ?? '' },
      } as Href);
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'Không thể đặt lại mật khẩu lúc này.'));
    } finally {
      setResetBusy(false);
    }
  };

  if (id === 'splash' || id === 'onboarding' || id === 'role-entry' || id === 'welcome') {
    const introTitle = id === 'onboarding' ? ['Khám phá hành trình của bạn', 'Tìm chỗ nghỉ phù hợp', 'Đặt phòng thật dễ dàng'][slide] : undefined;
    return (
      <AuthFrame title={TITLES[id]}>
        <IntroCard
          title={introTitle}
          imageIndex={id === 'onboarding' ? slide : id === 'welcome' ? 2 : id === 'role-entry' ? 1 : 0}
        />
        {id === 'onboarding' ? (
          <View style={styles.steps}>
            {[0, 1, 2].map((value) => (
              <ControlPressable
                accessibilityRole="button"
                accessibilityLabel={'Trang ' + (value + 1)}
                accessibilityState={{ selected: value === slide }}
                key={value}
                onPress={() => setSlide(value)}
                style={styles.stepControl}
              >
                <View style={[styles.stepDot, value === slide && styles.stepActive]} />
              </ControlPressable>
            ))}
          </View>
        ) : null}
        <View style={{ width: '100%' }}>
          <Button compact label={id === 'splash' ? 'Bắt đầu khám phá' : id === 'onboarding' ? (slide < 2 ? 'Tiếp tục' : 'Bắt đầu') : id === 'role-entry' ? 'Tiếp tục là khách du lịch' : 'Đăng nhập'} onPress={() => (id === 'splash' ? authRoute('onboarding') : id === 'onboarding' ? (slide < 2 ? setSlide(slide + 1) : authRoute('role-entry')) : id === 'role-entry' ? authRoute('welcome') : authRoute('login'))} />
        </View>
        {id === 'onboarding' ? <Button label="Bỏ qua" secondary onPress={() => authRoute('role-entry')} /> : null}
        {id === 'role-entry' ? <Button label="Đăng nhập Chủ khách sạn" secondary onPress={() => authRoute('login')} /> : null}
        {adminDemoEnabled && (id === 'splash' || id === 'role-entry') ? <Button label="Đăng nhập Admin (demo)" secondary onPress={() => router.push('/auth/admin-demo' as Href)} /> : null}
        {id === 'welcome' ? <Button label="Tạo tài khoản" secondary onPress={() => authRoute('register')} /> : null}
        {id === 'welcome' ? (
          <AuthAction label="Khám phá bằng tài khoản demo" onPress={() => {
            login('demo@bookingtravel.vn');
            complete();
          }} />
        ) : null}
      </AuthFrame>
    );
  }

  if (id === 'login' || id === 'register' || id === 'forgot' || id === 'reset') {
    const description = {
      login: 'Dùng email hoặc số điện thoại đã đăng ký để tiếp tục.',
      register: 'Tạo tài khoản Booking Travel để bắt đầu.',
      forgot: 'Nhập email đã đăng ký để yêu cầu mã đặt lại mật khẩu.',
      reset: 'Nhập mã OTP dành cho ' + (verificationEmail ?? 'email của bạn') + ' và tạo mật khẩu mới.',
    }[id];
    const busy = loginBusy || registerBusy || forgotBusy || resetBusy;
    return (
      <AuthFrame title={TITLES[id]} photo description={description}>
        {id === 'login' && (registered === '1' || registered === 'owner-requested') ? (
          <View style={styles.notice}>
            <T accessibilityLiveRegion="polite" style={styles.noticeText}>
              {registered === 'owner-requested' ? 'Đã tạo tài khoản khách. Hồ sơ chủ khách sạn cần email hoặc số điện thoại đã xác minh.' : 'Đã tạo tài khoản. Bạn có thể đăng nhập ngay.'}
            </T>
          </View>
        ) : null}
        {id === 'register' ? <Field autoComplete="name" error={fieldError('name')} label="Họ và tên" onChangeText={setName} placeholder="Nguyễn Minh Quang" value={name} /> : null}
        {id !== 'reset' ? <Field autoComplete={id === 'login' ? 'username' : 'email'} error={fieldError('email')} keyboardType={id === 'login' ? 'default' : 'email-address'} label={id === 'login' ? 'Email hoặc số điện thoại' : 'Email'} onChangeText={setEmail} placeholder={id === 'login' ? 'Email hoặc số điện thoại' : 'ban@example.com'} value={email} /> : null}
        {id === 'reset' ? (
          <Field
            autoComplete="one-time-code"
            error={fieldError('code')}
            keyboardType="number-pad"
            label="Mã OTP"
            maxLength={6}
            onChangeText={setCode}
            placeholder="Nhập 6 chữ số"
            value={code}
          />
        ) : null}
        {id === 'login' || id === 'register' || id === 'reset' ? (
          <>
            <Field autoComplete={id === 'login' ? 'current-password' : 'new-password'} error={fieldError('password')} label={id === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'} onChangeText={setPassword} placeholder="••••••••" secureTextEntry={!showPassword} value={password} />
            <View style={styles.passwordActions}>
              <AuthAction label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} pressed={showPassword} onPress={() => setShowPassword((visible) => !visible)} />
              {id === 'login' ? <AuthAction label="Quên mật khẩu?" onPress={() => authRoute('forgot')} /> : null}
            </View>
          </>
        ) : null}
        {id === 'register' ? (
          <>
            <Field autoComplete="new-password" error={fieldError('confirmPassword')} label="Xác nhận mật khẩu" onChangeText={setConfirmPassword} secureTextEntry={!showPassword} value={confirmPassword} />
            <Button compact label={registerAsOwner ? '✓ Đăng ký trở thành Chủ khách sạn' : 'Đăng ký trở thành Chủ khách sạn'} onPress={() => setRegisterAsOwner((value) => !value)} secondary />
            {registerAsOwner ? <Card><T style={{ color: colors.gray, lineHeight: 20 }}>Sau khi xác minh tài khoản, bạn sẽ nhập tên, địa chỉ, số liên hệ, ảnh khách sạn và giấy tờ để Admin duyệt. Khi được duyệt, bạn tiếp tục thêm phòng và hoàn thiện đăng tin.</T></Card> : null}
            <View style={styles.terms}>
              <ControlPressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accepted }}
                aria-checked={accepted}
                onPress={() => setAccepted(!accepted)}
                style={styles.checkboxRow}
              >
                <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>
                  {accepted ? <T aria-hidden style={styles.check}>✓</T> : null}
                </View>
                <T>Đồng ý điều khoản</T>
              </ControlPressable>
              {fieldError('terms') ? <ValidationMessage>{fieldError('terms')}</ValidationMessage> : null}
            </View>
          </>
        ) : null}
        {id === 'reset' ? <Field autoComplete="new-password" error={fieldError('confirmPassword')} label="Xác nhận mật khẩu mới" onChangeText={setConfirmPassword} secureTextEntry={!showPassword} value={confirmPassword} /> : null}
        {feedback && !feedback.field ? <ValidationMessage accessibilityRole="alert">{feedback.message}</ValidationMessage> : null}
        <Button
          disabled={busy}
          label={
            registerBusy
              ? 'Đang tạo tài khoản...'
              : loginBusy
                ? 'Đang đăng nhập...'
                : forgotBusy
                  ? 'Đang gửi mã OTP...'
                  : resetBusy
                    ? 'Đang đặt lại mật khẩu...'
                    : id === 'login'
                      ? 'Đăng nhập'
                      : id === 'register'
                        ? 'Tạo tài khoản'
                        : id === 'forgot'
                          ? 'Gửi mã OTP'
                          : 'Đặt lại mật khẩu'
          }
          onPress={() => {
            if (id === 'login') return submitLogin();
            if (id === 'register') return submitRegister();
            if (id === 'forgot') return submitForgotPassword();
            return submitPasswordReset();
          }}
        />
        {id === 'reset' && !currentResetSessionId ? (
          <Button label="Yêu cầu mã OTP mới" onPress={() => authRoute('forgot')} secondary />
        ) : null}
        {id === 'login' ? (
          <>
            <Button compact label="Tạo tài khoản mới" onPress={() => authRoute('register', returnTo === '/owner-application' ? { returnTo } : {})} secondary />
            {adminDemoEnabled ? <Button compact label="Đăng nhập Admin (demo)" onPress={() => router.push('/auth/admin-demo' as Href)} secondary /> : null}
          </>
        ) : null}
      </AuthFrame>
    );
  }

  if (id === 'otp')
    return (
      <AuthFrame title={TITLES[id]} photo description={otpDelivery === 'FAILED'
        ? 'Chưa xác nhận được email đã gửi. Hãy kiểm tra hộp thư hoặc thử gửi lại sau.'
        : 'Nhập mã OTP xác minh cho ' + (verificationEmail ?? 'email của bạn') + '.'}>
        <Field autoComplete="one-time-code" error={fieldError('code')} keyboardType="number-pad" label="Mã xác thực" maxLength={6} onChangeText={setCode} placeholder="Nhập 6 chữ số" value={code} />
        {feedback && !feedback.field ? <ValidationMessage accessibilityRole="alert">{feedback.message}</ValidationMessage> : null}
        {notice ? <View style={styles.notice}><T accessibilityLiveRegion="polite" style={styles.noticeText}>{notice}</T></View> : null}
        {!currentVerificationSessionId ? <Button label="Quay lại đăng ký" onPress={() => authRoute('register', returnTo === '/owner-application' ? { returnTo } : {})} secondary /> : null}
        <Button disabled={verifyBusy || resendBusy || !currentVerificationSessionId} label={verifyBusy ? 'Đang xác thực...' : 'Xác thực'} onPress={submitOtp} />
        <AuthAction
          label={resendBusy ? 'Đang gửi lại...' : 'Gửi lại mã'}
          disabled={verifyBusy || resendBusy || !currentVerificationSessionId}
          onPress={resendOtp}
        />
      </AuthFrame>
    );

  if (id === 'profile-setup')
    return (
      <AuthFrame title={TITLES[id]}>
        <Field label="Tên hiển thị" onChangeText={setName} value={name} />
        <Card>
          <T weight="semibold">Điểm đến yêu thích</T>
          <T style={{ color: colors.gray }}>Đà Nẵng · Hội An</T>
        </Card>
        <Button
          label="Tiếp tục"
          onPress={() => {
            updateProfile({ name });
            authRoute('preferences-setup');
          }}
        />
      </AuthFrame>
    );

  if (id === 'preferences-setup')
    return (
      <AuthFrame title={TITLES[id]}>
        <Card>
          <T weight="semibold">Bạn thích chuyến đi như thế nào?</T>
          <T style={{ color: colors.gray }}>Chọn sở thích để nhận gợi ý phù hợp.</T>
        </Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {['Biển', 'Ẩm thực', 'Văn hóa', 'Nghỉ dưỡng', 'Gia đình', 'Tiết kiệm'].map((item) => (
            <Chip key={item} label={item} selected={preferences.includes(item)} onPress={() => setPreferences(preferences.includes(item) ? preferences.filter((value) => value !== item) : [...preferences, item])} />
          ))}
        </View>
        <Button
          label="Tiếp tục"
          onPress={() => {
            updateProfile({ preferences });
            authRoute('location-permission');
          }}
        />
      </AuthFrame>
    );

  const requestLocation = async () => {
    setPermissionBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setPermissionError('Bạn chưa cấp quyền vị trí. Hãy chọn điểm đến thủ công để tiếp tục.');
        return;
      }
      login(profile.email);
      complete();
    } catch {
      setPermissionError('Không thể yêu cầu vị trí lúc này. Hãy chọn điểm đến thủ công.');
    } finally {
      setPermissionBusy(false);
    }
  };

  return (
    <AuthFrame title={TITLES[id]}>
      <Card style={{ backgroundColor: semantic.info.surface, paddingVertical: space.xxl }}>
        <T style={{ color: colors.primary, fontSize: 30 }}>⌖</T>
        <T weight="semibold" style={{ fontSize: 18 }}>
          Quyền vị trí
        </T>
        <T style={{ lineHeight: 20, color: colors.gray }}>Tìm khách sạn gần bạn tại Đà Nẵng. Bạn có thể nhập điểm đến thủ công nếu không cấp quyền.</T>
      </Card>
      <Card
        onPress={() => {
          login(profile.email);
          complete();
        }}
      >
        <T weight="semibold">Tìm thủ công</T>
        <T style={{ color: colors.gray }}>Đà Nẵng · Hội An · Nha Trang · Phú Quốc</T>
      </Card>
      {permissionError ? (
        <ValidationMessage accessibilityRole="alert">{permissionError}</ValidationMessage>
      ) : null}
      <Button disabled={permissionBusy} label={permissionBusy ? 'Đang yêu cầu quyền...' : 'Cho phép vị trí'} onPress={requestLocation} />
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  intro: { width: '100%', gap: space.md },
  introPhoto: { width: '100%', aspectRatio: 1.8, borderRadius: radius.lg },
  steps: { flexDirection: 'row', justifyContent: 'center' },
  stepControl: { width: touchTarget.standard, height: touchTarget.standard, justifyContent: 'center', alignItems: 'center' },
  stepDot: { width: space.sm, height: space.sm, borderRadius: radius.round, backgroundColor: color.borderControl },
  stepActive: { width: space.xxl, backgroundColor: color.primary },
  passwordActions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  terms: { gap: space.xs },
  checkboxRow: { minHeight: touchTarget.standard, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md },
  checkbox: { width: space.xl, height: space.xl, borderWidth: 1, borderColor: color.borderControl, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: color.primary, borderColor: color.primary },
  check: { color: color.primaryForeground },
  notice: { padding: space.md, borderRadius: radius.md, backgroundColor: semantic.success.surface },
  noticeText: { ...typography.label, color: semantic.success.text },
});
