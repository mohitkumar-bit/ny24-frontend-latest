import React from 'react';
import {
  ScrollView,
  Text,
  StyleSheet,
  TouchableOpacity,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { usePhonetic } from '@/hooks/usePhonetic';

import { categoryService, Category } from '@/services/category.service';
import { tokenStorage } from '@/services/tokenStorage';
import { Skeleton } from '@/components/Skeleton';
import { preventAndroidChipTextClip } from '@/utils/androidTextFix';

interface CategoryListProps {
  onSelectCategory: (id: string, label: string) => void;
  activeCategoryId: string;
}

const AUTO_SCROLL_SPEED_PX_PER_SEC = 36;
const RESUME_DELAY_MS = 1500;

export const CategoryList = ({ onSelectCategory, activeCategoryId }: CategoryListProps) => {
  const { t } = useTranslation();
  const phonetic = usePhonetic();
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [loading, setLoading] = React.useState(true);

  const scrollViewRef = React.useRef<ScrollView>(null);
  const contentWidthRef = React.useRef(0);
  const containerWidthRef = React.useRef(0);
  const scrollXRef = React.useRef(0);
  const directionRef = React.useRef<1 | -1>(1);
  const pausedRef = React.useRef(false);
  const resumeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      const token = await tokenStorage.getAccessToken();
      if (!token || cancelled) {
        setLoading(false);
        return;
      }

      try {
        const data = await categoryService.getCategories();
        if (!cancelled) {
          setCategories([{ _id: 'all', name: 'All', icon: 'grid-outline' }, ...data]);
        }
      } catch (error) {
        console.error('Error fetching categories for list:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (loading || categories.length === 0) return;

    let rafId: number | null = null;
    let lastTime = Date.now();

    const step = () => {
      const now = Date.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const maxScroll = contentWidthRef.current - containerWidthRef.current;
      if (!pausedRef.current && maxScroll > 4) {
        let nextX = scrollXRef.current + directionRef.current * AUTO_SCROLL_SPEED_PX_PER_SEC * dt;

        if (nextX >= maxScroll) {
          nextX = maxScroll;
          directionRef.current = -1;
        } else if (nextX <= 0) {
          nextX = 0;
          directionRef.current = 1;
        }

        scrollXRef.current = nextX;
        scrollViewRef.current?.scrollTo({ x: nextX, animated: false });
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    };
  }, [loading, categories.length]);

  const pauseAutoScroll = () => {
    pausedRef.current = true;
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  const scheduleResume = () => {
    if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(() => {
      pausedRef.current = false;
    }, RESUME_DELAY_MS);
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pausedRef.current) {
      scrollXRef.current = e.nativeEvent.contentOffset.x;
    }
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    containerWidthRef.current = e.nativeEvent.layout.width;
  };

  const handleContentSizeChange = (width: number) => {
    contentWidthRef.current = width;
  };

  return (
    <ScrollView
      ref={scrollViewRef}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      onLayout={handleLayout}
      onContentSizeChange={handleContentSizeChange}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      onScrollBeginDrag={pauseAutoScroll}
      onScrollEndDrag={scheduleResume}
      onMomentumScrollEnd={scheduleResume}
    >
      {loading ? (
        [1, 2, 3, 4, 5].map((_, i) => (
          <Skeleton key={i} width={100} height={40} borderRadius={20} />
        ))
      ) : categories.map((item) => (
        <TouchableOpacity
          key={item._id}
          style={[
            styles.chip,
            activeCategoryId === item._id && styles.activeChip
          ]}
          onPress={() => {
            pauseAutoScroll();
            onSelectCategory(item._id, item._id === 'all' ? '' : phonetic(item.name));
            scheduleResume();
          }}
        >
          <Ionicons
            name={item.icon as any}
            size={15}
            color={activeCategoryId === item._id ? '#fff' : '#666'}
            style={styles.icon}
          />
          <Text style={[
            styles.chipText,
            preventAndroidChipTextClip(),
            activeCategoryId === item._id && styles.activeChipText
          ]}>
            {item._id === 'all' ? t('categories.all') : phonetic(item.name)}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingVertical: 7,
    gap: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: '#eee',
  },
  activeChip: {
    backgroundColor: '#FF9500',
    borderColor: '#FF9500',
  },
  icon: {
    marginRight: 8,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  activeChipText: {
    color: '#fff',
  },
});
