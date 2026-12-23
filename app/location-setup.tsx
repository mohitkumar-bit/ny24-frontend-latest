import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/Logo';
import { LocationPickerModal } from '@/components/home/LocationPickerModal';
import { useAppLocation } from '@/contexts/AppLocationContext';
import { locationStorage } from '@/services/locationStorage';
import { needsLocationSetup } from '@/utils/locationNavigation';
import { isWorkerProfilePromptPending } from '@/utils/workerProfilePrompt';

type SetupPhase = 'checking' | 'detecting' | 'manual';

export default function LocationSetupScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { detectLocation, location } = useAppLocation();
  const [phase, setPhase] = useState<SetupPhase>('checking');
  const hasNavigated = useRef(false);

  const finishSetup = useCallback(async () => {
    if (hasNavigated.current) return;
    hasNavigated.current = true;
    const goToWorkerPrompt = await isWorkerProfilePromptPending();
    router.replace((goToWorkerPrompt ? '/worker-register' : '/(tabs)') as any);
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const stillNeeds = await needsLocationSetup();
      if (!stillNeeds) {
        void finishSetup();
        return;
      }

      if (cancelled) return;
      setPhase('detecting');

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const detected = await detectLocation();
          if (detected?.city?.trim()) {
            await locationStorage.markSetupComplete();
            void finishSetup();
            return;
          }
        }
      } catch {
        // User can pick location manually below.
      }

      if (!cancelled) {
        setPhase('manual');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [detectLocation, finishSetup]);

  useEffect(() => {
    if (!location?.city?.trim()) return;
    void locationStorage.markSetupComplete().then(() => {
      void finishSetup();
    });
  }, [location?.city, finishSetup]);

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#FF9500', '#FFFFFF', '#FFFFFF', '#00A300']}
        locations={[0, 0.35, 0.65, 1]}
        style={StyleSheet.absoluteFill}
      />

      <SafeAreaView style={styles.safeArea}>
        {phase !== 'manual' ? (
          <View style={styles.center}>
            <Logo size={72} />
            <Text style={styles.title}>{t('locationSetup.title')}</Text>
            <Text style={styles.subtitle}>
              {t('locationSetup.subtitle')}
            </Text>
            <ActivityIndicator size="large" color="#FF9500" style={styles.loader} />
            <Text style={styles.status}>
              {phase === 'checking' ? t('locationSetup.gettingStarted') : t('locationSetup.detecting')}
            </Text>
          </View>
        ) : null}
      </SafeAreaView>

      <LocationPickerModal
        visible={phase === 'manual'}
        required
        isFirstTime
        onLocationSet={() => {
          void finishSetup();
        }}
        onClose={() => {
          if (location?.city?.trim()) {
            void finishSetup();
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 24,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 10,
  },
  loader: {
    marginTop: 32,
  },
  status: {
    marginTop: 14,
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '600',
  },
});
