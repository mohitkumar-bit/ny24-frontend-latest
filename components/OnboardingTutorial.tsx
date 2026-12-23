import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { consumeOnboardingTutorial } from '@/utils/onboardingTutorial';

type TutorialStep = {
  key: 'welcome' | 'createPost' | 'workerProfile' | 'myAds' | 'findWorkers' | 'done';
  route: string;
  pathname: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
};

const STEPS: TutorialStep[] = [
  { key: 'welcome', route: '/(tabs)', pathname: '/', icon: 'sparkles', color: '#FF9500' },
  { key: 'createPost', route: '/(tabs)', pathname: '/', icon: 'add', color: '#FF9500' },
  { key: 'workerProfile', route: '/(tabs)/profile', pathname: '/profile', icon: 'person-add', color: '#00A300' },
  { key: 'myAds', route: '/my-ads', pathname: '/my-ads', icon: 'megaphone', color: '#7C3AED' },
  { key: 'findWorkers', route: '/(tabs)/workers', pathname: '/workers', icon: 'people', color: '#2563EB' },
  { key: 'done', route: '/(tabs)', pathname: '/', icon: 'checkmark-circle', color: '#00A300' },
];

const HOME_PATHNAME = '/';

/**
 * One-time guided tour shown on the Home screen right after a new account is created.
 * Each step moves to the screen it describes; every step can be skipped.
 */
export function OnboardingTutorial() {
  const { t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [stepIndex, setStepIndex] = React.useState<number | null>(null);
  const checkingRef = React.useRef(false);

  React.useEffect(() => {
    if (stepIndex !== null || pathname !== HOME_PATHNAME || checkingRef.current) return;
    checkingRef.current = true;
    const timer = setTimeout(() => {
      consumeOnboardingTutorial()
        .then((shouldShow) => {
          if (shouldShow) setStepIndex(0);
        })
        .finally(() => {
          checkingRef.current = false;
        });
    }, 700);
    return () => {
      clearTimeout(timer);
      checkingRef.current = false;
    };
  }, [pathname, stepIndex]);

  const step = stepIndex === null ? null : STEPS[stepIndex];

  React.useEffect(() => {
    if (step && pathname !== step.pathname) {
      router.navigate(step.route as any);
    }
    // Only react to step changes; the user cannot navigate while the tour is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex]);

  if (!step || stepIndex === null) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STEPS.length - 1;

  const close = () => {
    setStepIndex(null);
    if (pathname !== HOME_PATHNAME) router.navigate('/(tabs)' as any);
  };
  const next = () => (isLast ? close() : setStepIndex(stepIndex + 1));
  const back = () => {
    if (!isFirst) setStepIndex(stepIndex - 1);
  };

  return (
    <Modal transparent animationType="fade" statusBarTranslucent visible onRequestClose={back}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { marginBottom: insets.bottom + 90 }]}>
          <View style={styles.headerRow}>
            <Text style={styles.progress}>
              {t('tutorial.progress', { current: stepIndex + 1, total: STEPS.length })}
            </Text>
            {!isLast && (
              <TouchableOpacity onPress={close} hitSlop={12} accessibilityRole="button">
                <Text style={styles.skip}>{t('tutorial.skip')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={[styles.iconWrap, { backgroundColor: `${step.color}1A` }]}>
            <Ionicons name={step.icon} size={30} color={step.color} />
          </View>

          <Text style={styles.title}>{t(`tutorial.steps.${step.key}.title`)}</Text>
          <Text style={styles.body}>{t(`tutorial.steps.${step.key}.body`)}</Text>

          <View style={styles.dots}>
            {STEPS.map((s, index) => (
              <View
                key={s.key}
                style={[styles.dot, index === stepIndex && { backgroundColor: step.color, width: 18 }]}
              />
            ))}
          </View>

          <View style={styles.actions}>
            {!isFirst ? (
              <TouchableOpacity style={styles.secondaryBtn} onPress={back} accessibilityRole="button">
                <Text style={styles.secondaryText}>{t('tutorial.back')}</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.actionSpacer} />
            )}
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: step.color }]}
              onPress={next}
              accessibilityRole="button"
            >
              <Text style={styles.primaryText}>
                {isLast ? t('tutorial.finish') : isFirst ? t('tutorial.start') : t('tutorial.next')}
              </Text>
              {!isLast && <Ionicons name="arrow-forward" size={18} color="#fff" />}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  progress: {
    fontSize: 13,
    fontWeight: '600',
    color: '#667085',
  },
  skip: {
    fontSize: 14,
    fontWeight: '700',
    color: '#667085',
  },
  iconWrap: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#182238',
    marginBottom: 8,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: '#475467',
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 18,
    marginBottom: 18,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E4E7EC',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionSpacer: {
    flex: 1,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E7EC',
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#344054',
  },
  primaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
});
