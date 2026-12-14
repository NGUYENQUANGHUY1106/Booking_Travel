import { Redirect, router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { ValidationMessage } from '@/components/control';
import { AuthAction, AuthFrame } from '@/features/auth/AuthFrame';
import { Button, Field } from '@/features/traveler/ui';
import { breakpoint, color } from '@/theme';

import { ADMIN_DEMO_EMAIL, isAdminDemoEnabled, mockAdminAuthService } from '@/features/admin/session';
import { AdminSidebar } from '@/features/admin/dashboard/components';
import { useTravelerStore } from '@/features/traveler/store';

export default function AdminDemoLogin() {
  const { width } = useWindowDimensions();
  const [email, setEmail] = useState(ADMIN_DEMO_EMAIL);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const login = useTravelerStore((state) => state.login);

  if (!__DEV__ || !isAdminDemoEnabled(process.env.EXPO_PUBLIC_ENABLE_ADMIN_DEMO)) return <Redirect href="/auth/login" />;

  const submit = async () => {
    if (!email.trim() || !password) { setError('Vui lòng nhập email và mật khẩu.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Email không hợp lệ.'); return; }
    setLoading(true);
    const demoSession = await mockAdminAuthService.signIn(email, password);
    if (!demoSession) {
      setError('Thông tin đăng nhập demo Admin không đúng.');
      setLoading(false);
      return;
    }
    setError('');
    login(demoSession.email, demoSession.role);
    router.replace('/admin' as Href);
  };

  return (
    <View style={styles.screen}>
      {width >= breakpoint.desktop ? <AdminSidebar compact={false} onUnavailable={() => {}} /> : null}
      <AuthFrame title="Đăng nhập quản trị demo" description="Dùng tài khoản mẫu trong README để xem giao diện quản trị.">
        <Field autoComplete="username" keyboardType="email-address" label="Email Admin demo" onChangeText={setEmail} value={email} />
        <Field autoComplete="current-password" label="Mật khẩu Admin demo" onChangeText={setPassword} secureTextEntry={!showPassword} value={password} />
        <AuthAction label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} pressed={showPassword} onPress={() => setShowPassword((visible) => !visible)} />
        {error ? <ValidationMessage accessibilityRole="alert">{error}</ValidationMessage> : null}
        <Button disabled={loading} label={loading ? 'Đang đăng nhập...' : 'Đăng nhập'} onPress={() => void submit()} />
      </AuthFrame>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', backgroundColor: color.background },
});
