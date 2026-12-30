import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

/** How far the add-post button rises above the top edge of the tab bar. */
export const ADD_POST_BUTTON_LIFT = 22;

const BUTTON_SIZE = 60;

export const FloatingButton = () => {
  const router = useRouter();
  const { t } = useTranslation();

  return (
    <TouchableOpacity
      style={styles.button}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={t('createPost.title')}
      onPress={() => router.push('/create-post' as any)}
    >
      <Ionicons name="add" size={32} color="#fff" />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    top: 0,
    left: '50%',
    marginLeft: -BUTTON_SIZE / 2,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    borderWidth: 4,
    borderColor: '#fff',
    backgroundColor: '#FF9500',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 30,
    zIndex: 30,
  },
});
