import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { adminVerificationService } from '@/services/verification.service';
import { useTranslation } from 'react-i18next';

export default function AdminVerificationScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const [secret, setSecret] = useState('');
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<any[]>([]);

  const loadPending = async () => {
    if (!secret.trim()) {
      Alert.alert(t('adminVerification.secretRequired'));
      return;
    }
    setLoading(true);
    try {
      const list = await adminVerificationService.listPending(secret.trim());
      setPending(list);
    } catch (err: any) {
      Alert.alert(t('common.error'), err.response?.data?.message || t('adminVerification.loadFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (userId: string) => {
    try {
      await adminVerificationService.approve(userId, secret.trim());
      Alert.alert(t('adminVerification.approvedTitle'), t('adminVerification.approvedMessage'));
      loadPending();
    } catch (err: any) {
      Alert.alert(t('common.error'), err.response?.data?.message || t('adminVerification.approveFailed'));
    }
  };

  const handleReject = async (userId: string) => {
    try {
      await adminVerificationService.reject(userId, secret.trim(), 'Aadhaar could not be verified');
      Alert.alert(t('adminVerification.rejectedTitle'), t('adminVerification.rejectedMessage'));
      loadPending();
    } catch (err: any) {
      Alert.alert(t('common.error'), err.response?.data?.message || t('adminVerification.rejectFailed'));
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('adminVerification.title')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>{t('adminVerification.hint')}</Text>
        <TextInput
          style={styles.input}
          placeholder={t('adminVerification.secretPlaceholder')}
          secureTextEntry
          value={secret}
          onChangeText={setSecret}
        />
        <TouchableOpacity style={styles.loadBtn} onPress={loadPending}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.loadBtnText}>{t('adminVerification.loadPending')}</Text>
          )}
        </TouchableOpacity>

        {pending.map((item) => {
          const aadhaarNo = item.aadhaarNumber || item.maskedAadhaar;
          const photo =
            item.selfieUrl ||
            item.aadhaarDetails?.photoLink ||
            item.aadhaar?.photoLink ||
            null;
          const isDataUri =
            typeof photo === 'string' &&
            (photo.startsWith('data:') || photo.length > 200);

          return (
            <View key={item.id} style={styles.card}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.email}>{item.email}</Text>
              {item.phone ? (
                <Text style={styles.meta}>{t('adminVerification.phone', { phone: item.phone })}</Text>
              ) : null}
              <Text style={styles.meta}>
                {t('adminVerification.submitted', {
                  date: item.submittedAt ? new Date(item.submittedAt).toLocaleString() : '—',
                })}
              </Text>
              <Text style={[styles.meta, styles.ready]}>
                {t('adminVerification.readyToApprove')}
              </Text>

              <View style={styles.aadhaarBox}>
                <Text style={styles.aadhaarTitle}>{t('adminVerification.aadhaarDetails')}</Text>
                {aadhaarNo ? (
                  <Text style={styles.detail}>{t('adminVerification.aadhaar', { aadhaar: aadhaarNo })}</Text>
                ) : null}
                {item.aadhaarName ? (
                  <Text style={styles.detail}>
                    {t('adminVerification.aadhaarName', { name: item.aadhaarName })}
                  </Text>
                ) : null}
                {item.aadhaarDob ? (
                  <Text style={styles.detail}>
                    {t('adminVerification.aadhaarDob', { dob: item.aadhaarDob })}
                  </Text>
                ) : null}
                {item.aadhaarGender ? (
                  <Text style={styles.detail}>
                    {t('adminVerification.aadhaarGender', { gender: item.aadhaarGender })}
                  </Text>
                ) : null}
                {item.aadhaarCareOf ? (
                  <Text style={styles.detail}>
                    {t('adminVerification.aadhaarCareOf', { careOf: item.aadhaarCareOf })}
                  </Text>
                ) : null}
                {item.aadhaarAddress ? (
                  <Text style={styles.detail}>
                    {t('adminVerification.aadhaarAddress', { address: item.aadhaarAddress })}
                  </Text>
                ) : null}
              </View>

              {photo && !isDataUri ? (
                <Image source={{ uri: photo }} style={styles.thumb} />
              ) : null}

              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.approveBtn}
                  onPress={() => handleApprove(item.id)}
                >
                  <Text style={styles.approveText}>{t('adminVerification.approve')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.rejectBtn} onPress={() => handleReject(item.id)}>
                  <Text style={styles.rejectText}>{t('adminVerification.reject')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 40,
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16, paddingBottom: 40 },
  hint: { fontSize: 13, color: '#64748B', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  loadBtn: {
    backgroundColor: '#FF9500',
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  loadBtnText: { color: '#fff', fontWeight: '700' },
  card: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  name: { fontSize: 16, fontWeight: '700' },
  email: { fontSize: 13, color: '#64748B', marginTop: 2 },
  meta: { fontSize: 12, color: '#94A3B8', marginTop: 6 },
  aadhaarBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  aadhaarTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginBottom: 4 },
  detail: { fontSize: 12, color: '#334155', marginTop: 4, lineHeight: 18 },
  ready: { color: '#00A300', fontWeight: '600' },
  wait: { color: '#FF9500', fontWeight: '600' },
  thumb: { width: '100%', height: 120, borderRadius: 8, marginTop: 10 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  approveBtn: {
    flex: 1,
    backgroundColor: '#00A300',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  approveText: { color: '#fff', fontWeight: '700' },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  rejectText: { color: '#DC2626', fontWeight: '700' },
});
