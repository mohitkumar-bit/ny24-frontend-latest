import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  ScrollView,
  Keyboard,
  Platform,
} from 'react-native';
import { KeyboardAvoidingView } from '@/utils/keyboardController';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useScriptStyles } from '@/hooks/useScriptStyles';
import { useAppLocation } from '@/contexts/AppLocationContext';
import { usePhonetic } from '@/hooks/usePhonetic';
import { locationStorage } from '@/services/locationStorage';
import {
  searchLocationSuggestions,
  resolveLocationSuggestion,
  type LocationSuggestion,
} from '@/services/location.service';

type LocationPickerModalProps = {
  visible: boolean;
  onClose: () => void;
  onLocationSet?: () => void;
  /** User must set location before dismissing (first login). */
  required?: boolean;
  /** Show first-time onboarding copy. */
  isFirstTime?: boolean;
  /** Leave space for bottom tab bar so navigation stays tappable (iOS). */
  reserveTabBarSpace?: boolean;
};

export function LocationPickerModal({
  visible,
  onClose,
  onLocationSet,
  required = false,
  isFirstTime = false,
  reserveTabBarSpace = false,
}: LocationPickerModalProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const styles = useScriptStyles(baseStyles);
  const phonetic = usePhonetic();
  const tabBarClearance = reserveTabBarSpace ? 60 + Math.max(insets.bottom, 10) : 0;
  const { location, detecting, setLocation, detectLocation } = useAppLocation();
  const [cityInput, setCityInput] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestionsQueryRef = useRef('');
  const nearRef = useRef(location?.coordinates);
  nearRef.current = location?.coordinates;
  const nearCityRef = useRef(location?.city);
  nearCityRef.current = location?.city;
  const scrollRef = useRef<ScrollView>(null);
  const inputOffsetRef = useRef(0);
  const scrollHeightRef = useRef(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (!visible) {
      setKeyboardOpen(false);
      return;
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  // Keep the city input and its suggestions in view above the keyboard.
  useEffect(() => {
    if (!keyboardOpen) return;
    const timer = setTimeout(() => {
      const inputTop = inputOffsetRef.current;
      const neededBottom = inputTop + (suggestions.length > 0 ? 220 : 120);
      const y = Math.min(inputTop, Math.max(neededBottom - scrollHeightRef.current, 0));
      scrollRef.current?.scrollTo({ y, animated: true });
    }, Platform.OS === 'ios' ? 120 : 160);
    return () => clearTimeout(timer);
  }, [keyboardOpen, suggestions.length]);

  useEffect(() => {
    if (visible) {
      setCityInput(location?.city || '');
      setSuggestions([]);
    }
  }, [visible, location?.city]);

  useEffect(() => {
    if (!visible) return;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const query = cityInput.trim();
    if (query.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      const results = await searchLocationSuggestions(query, nearRef.current, nearCityRef.current);
      if (cancelled) return;
      suggestionsQueryRef.current = query;
      setSuggestions(results);
      setSearching(false);
    }, 450);

    return () => {
      cancelled = true;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [cityInput, visible]);

  const finishLocation = async () => {
    await locationStorage.markSetupComplete();
    onLocationSet?.();
    onClose();
  };

  const applySuggestion = async (selected: LocationSuggestion) => {
    setSaving(true);
    try {
      const suggestion = await resolveLocationSuggestion(selected);
      await setLocation({
        display: suggestion.display,
        city: suggestion.city,
        state: suggestion.state,
        coordinates: suggestion.coordinates,
      });
      setCityInput(suggestion.city);
      setSuggestions([]);
      await finishLocation();
    } catch {
      Alert.alert(t('common.error'), t('locationPicker.saveThisFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDetect = async () => {
    try {
      await detectLocation();
      await finishLocation();
    } catch (error) {
      Alert.alert(
        t('locationPicker.locationFailed'),
        error instanceof Error ? error.message : t('locationPicker.detectFailed')
      );
    }
  };

  const handleSaveCity = async () => {
    const city = cityInput.trim();
    if (!city) {
      Alert.alert(t('locationPicker.enterLocation'), t('locationPicker.enterCityPrompt'));
      return;
    }

    if (suggestions.length > 0 && suggestionsQueryRef.current === city) {
      await applySuggestion(suggestions[0]);
      return;
    }

    setSaving(true);
    try {
      const results = await searchLocationSuggestions(city, nearRef.current, nearCityRef.current);
      if (results.length > 0) {
        await applySuggestion(results[0]);
        return;
      }

      await setLocation({
        display: city,
        city,
      });
      await finishLocation();
    } catch {
      Alert.alert(t('common.error'), t('locationPicker.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (required) return;
    onClose();
  };

  const title = isFirstTime ? t('locationPicker.firstTimeTitle') : t('locationPicker.title');
  const subtitle = isFirstTime
    ? t('locationPicker.firstTimeSubtitle')
    : t('locationPicker.subtitle');

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[styles.overlay, keyboardOpen && { paddingTop: Math.max(insets.top, 12) }]}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <TouchableOpacity
          style={[styles.backdrop, tabBarClearance > 0 && { bottom: tabBarClearance }]}
          activeOpacity={1}
          onPress={handleClose}
          disabled={required}
        />
        <View
          style={[
            styles.sheet,
            keyboardOpen
              ? { maxHeight: '100%', paddingBottom: 8 }
              : { paddingBottom: Math.max(insets.bottom, 20) },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            {!required ? (
              <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            ) : null}
          </View>

          {isFirstTime ? (
            <View style={styles.firstTimeBanner}>
              <Ionicons name="information-circle" size={18} color="#C2410C" />
              <Text style={styles.firstTimeText}>
                {t('locationPicker.firstTimeBanner')}
              </Text>
            </View>
          ) : null}

          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            onLayout={(event) => {
              scrollHeightRef.current = event.nativeEvent.layout.height;
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.subtitle, keyboardOpen && styles.compactGap]}>{subtitle}</Text>

            {location?.display && !isFirstTime ? (
              <View style={[styles.currentBox, keyboardOpen && styles.compactGap]}>
                <Ionicons name="location" size={18} color="#00A300" />
                <Text style={styles.currentText} numberOfLines={2}>
                  {phonetic(location.display)}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.detectBtn, keyboardOpen && styles.compactGap]}
              onPress={handleDetect}
              disabled={detecting || saving}
            >
              {detecting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="navigate" size={18} color="#fff" />
                  <Text style={styles.detectText}>{t('locationPicker.useCurrentLocation')}</Text>
                </>
              )}
            </TouchableOpacity>

            <View style={[styles.dividerRow, keyboardOpen && styles.compactGap]}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>{t('locationPicker.or')}</Text>
              <View style={styles.dividerLine} />
            </View>

            <Text
              style={styles.inputLabel}
              onLayout={(event) => {
                inputOffsetRef.current = event.nativeEvent.layout.y;
              }}
            >
              {t('locationPicker.enterCityArea')}
            </Text>
            <View style={styles.inputWrap}>
              <Ionicons name="search-outline" size={18} color="#94A3B8" />
              <TextInput
                style={styles.input}
                placeholder={t('locationPicker.cityPlaceholder')}
                placeholderTextColor="#94A3B8"
                value={cityInput}
                onChangeText={setCityInput}
                autoCapitalize="words"
                returnKeyType="search"
                onSubmitEditing={handleSaveCity}
              />
              {searching ? <ActivityIndicator size="small" color="#FF9500" /> : null}
            </View>

            {suggestions.length > 0 ? (
              <View style={styles.suggestionsBox}>
                {suggestions.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.suggestionRow}
                    onPress={() => applySuggestion(item)}
                    disabled={saving}
                  >
                    <Ionicons name="location-outline" size={16} color="#64748B" />
                    <Text style={styles.suggestionText} numberOfLines={2}>
                      {phonetic(item.display)}
                    </Text>
                  </TouchableOpacity>
                ))}
                {suggestions.some((item) => item.placeId) ? (
                  <Text style={styles.attribution}>Google Maps</Text>
                ) : null}
              </View>
            ) : null}

            {!searching && cityInput.trim().length >= 2 && suggestions.length === 0 ? (
              <Text style={styles.noResultsText}>{t('locationPicker.noMatches')}</Text>
            ) : null}

            <TouchableOpacity
              style={[styles.saveBtn, (saving || detecting) && styles.saveBtnDisabled]}
              onPress={handleSaveCity}
              disabled={saving || detecting}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveText}>{t('locationPicker.searchInArea')}</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    maxHeight: '88%',
    flexShrink: 1,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  compactGap: {
    marginBottom: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    marginTop: 10,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  title: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: '#0F172A',
    flex: 1,
    paddingRight: 8,
  },
  closeBtn: {
    padding: 4,
  },
  firstTimeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFF7ED',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  firstTimeText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Inter_500Medium',
    color: '#9A3412',
    lineHeight: 18,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: '#64748B',
    marginBottom: 16,
    lineHeight: 18,
  },
  currentBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  currentText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#166534',
  },
  detectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#00A300',
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 20,
  },
  detectText: {
    color: '#fff',
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#94A3B8',
  },
  inputLabel: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    color: '#475569',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    backgroundColor: '#F8FAFC',
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: '#0F172A',
  },
  suggestionsBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 12,
    backgroundColor: '#fff',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  suggestionText: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: '#334155',
  },
  attribution: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: '#5E5E5E',
    textAlign: 'right',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  noResultsText: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: '#94A3B8',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  saveBtn: {
    backgroundColor: '#FF9500',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  saveText: {
    color: '#fff',
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
});
