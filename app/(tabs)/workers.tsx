import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, Pressable, StatusBar, RefreshControl, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { usePhonetic } from '@/hooks/usePhonetic';
import { workerService } from '@/services/worker.service';
import { authService } from '@/services/auth.service';
import { CategoryList } from '@/components/home/CategoryList';
import { WorkerCard, Worker } from '@/components/workers/WorkerCard';
import { Skeleton } from '@/components/Skeleton';
import { FilterModal } from '@/components/home/FilterModal';
import { LocationPickerModal } from '@/components/home/LocationPickerModal';
import { SearchCategorySuggestions } from '@/components/home/SearchCategorySuggestions';
import { WorkersHeader } from '@/components/workers/WorkersHeader';
import { useAppLocation } from '@/contexts/AppLocationContext';
import type { Category } from '@/services/category.service';
import { buildNearbyParams } from '@/utils/nearbyParams';

const WorkersScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const phonetic = usePhonetic();
  const { location } = useAppLocation();
  const [showCreateWorkerProfile, setShowCreateWorkerProfile] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      authService
        .getProfile()
        .then((profile: any) => {
          if (active) setShowCreateWorkerProfile(!!profile && !profile.isWorker);
        })
        .catch(() => {
          if (active) setShowCreateWorkerProfile(false);
        });
      return () => {
        active = false;
      };
    }, [])
  );
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const searchInputRef = useRef<TextInput>(null);
  const headerHeightRef = useRef(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const activeFiltersRef = useRef<any>({});
  const searchQueryRef = useRef('');
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchBlurRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectingSuggestionRef = useRef(false);
  const [isFilterVisible, setIsFilterVisible] = useState(false);
  const [isLocationPickerVisible, setIsLocationPickerVisible] = useState(false);
  const [activeFilters, setActiveFilters] = useState<any>({});
  activeFiltersRef.current = activeFilters;
  searchQueryRef.current = searchQuery;

  const clearSearchTimers = () => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (searchBlurRef.current) clearTimeout(searchBlurRef.current);
  };

  const fetchWorkers = useCallback(async (filters: any, query: string) => {
    setLoading(true);
    try {
      const params: any = { ...filters };
      const trimmedQuery = query.trim();
      if (trimmedQuery) {
        params.search = trimmedQuery;
        if (!filters?.city) delete params.city;
      } else if (filters?.city) {
        params.city = filters.city;
      } else {
        Object.assign(
          params,
          buildNearbyParams(location, { hasSearch: false, filterCity: filters?.city })
        );
      }

      const data = await workerService.searchWorkers(params);
      setWorkers(Array.isArray(data) ? data.filter((w) => w?.user?._id) : []);
    } catch (error) {
      console.error('Error fetching workers:', error);
    } finally {
      setLoading(false);
    }
  }, [location]);

  useEffect(() => {
    void fetchWorkers(activeFiltersRef.current, searchQueryRef.current);
  }, [fetchWorkers, location?.city, location?.state, location?.coordinates]);

  const handleSearchInput = (query: string, filters: any = activeFiltersRef.current) => {
    setSearchQuery(query);
    setShowSuggestions(query.trim().length > 0);

    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      void fetchWorkers(filters, query);
    }, 400);
  };

  const closeSuggestions = useCallback(() => {
    if (searchBlurRef.current) clearTimeout(searchBlurRef.current);
    selectingSuggestionRef.current = false;
    setShowSuggestions(false);
  }, []);

  const handleSearchSubmit = async (query: string = '', filters: any = activeFiltersRef.current) => {
    clearSearchTimers();
    closeSuggestions();
    setSearchQuery(query);
    await fetchWorkers(filters, query);
  };

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      if (searchBlurRef.current) clearTimeout(searchBlurRef.current);
    };
  }, []);

  const handleSelectSuggestedCategory = (category: Category) => {
    selectingSuggestionRef.current = true;
    clearSearchTimers();
    Keyboard.dismiss();
    searchInputRef.current?.blur();
    const updatedFilters = { ...activeFiltersRef.current, category: category._id };
    setActiveCategory(category._id);
    setActiveFilters(updatedFilters);
    setShowSuggestions(false);
    setSearchQuery('');
    void fetchWorkers(updatedFilters, '');
    selectingSuggestionRef.current = false;
  };

  const handleCategorySelect = (categoryId: string | null) => {
    const newCategory = activeCategory === categoryId ? null : categoryId;
    setActiveCategory(newCategory);
    const updatedFilters = { ...activeFiltersRef.current, category: newCategory || undefined };
    setActiveFilters(updatedFilters);
    void handleSearchSubmit('', updatedFilters);
  };

  const handleApplyFilters = (filters: any) => {
    clearSearchTimers();
    setActiveFilters(filters);
    setActiveCategory(filters.category || null);
    setSearchQuery('');
    setShowSuggestions(false);
    void fetchWorkers(filters, '');
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchWorkers(activeFiltersRef.current, searchQueryRef.current);
    setRefreshing(false);
  };

  const renderListHeader = () => {
    if (!loading && workers.length === 0) return null;

    return (
      <View style={styles.listHeader}>
        <View style={styles.resultsRow}>
          <Text style={styles.resultsCount}>
            {location?.city
              ? t('workers.countIn', { count: workers.length, city: phonetic(location.city) })
              : t('workers.countAvailable', { count: workers.length })}
          </Text>
        </View>

      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <LinearGradient
        colors={['#FF9500', '#FFFFFF', '#FFFFFF']}
        locations={[0, 0.2, 1]}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <View
          style={styles.stickyHeader}
          onLayout={(e) => {
            const next = Math.ceil(e.nativeEvent.layout.height);
            if (next <= 0) return;
            if (Math.abs(next - headerHeightRef.current) < 8) return;
            headerHeightRef.current = next;
            setHeaderHeight(next);
          }}
        >
          <LinearGradient
            colors={['#FF9500', '#FFFFFF']}
            style={StyleSheet.absoluteFill}
          />
          <WorkersHeader onLocationPress={() => setIsLocationPickerVisible(true)} />

          <View style={styles.searchBlock}>
            <View style={styles.searchContainer}>
              <View style={styles.searchRow}>
              <View style={styles.searchBar}>
                <Ionicons name="search-outline" size={22} color="#999" style={styles.searchIcon} />
                <TextInput
                  ref={searchInputRef}
                  placeholder={t('workers.searchPlaceholder')}
                  placeholderTextColor="#999"
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={(text) => handleSearchInput(text)}
                  onFocus={() => {
                    if (searchBlurRef.current) clearTimeout(searchBlurRef.current);
                    if (searchQuery.trim().length > 0) setShowSuggestions(true);
                  }}
                  onBlur={() => {
                    if (selectingSuggestionRef.current) return;
                    searchBlurRef.current = setTimeout(() => {
                      selectingSuggestionRef.current = false;
                      setShowSuggestions(false);
                    }, 250);
                  }}
                  onSubmitEditing={() => {
                    void handleSearchSubmit();
                  }}
                  returnKeyType="search"
                  autoCorrect={false}
                  autoCapitalize="none"
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      closeSuggestions();
                      handleSearchInput('', { ...activeFilters, city: undefined });
                      void handleSearchSubmit('', { ...activeFilters, city: undefined });
                    }}
                  >
                    <Ionicons name="close-circle" size={20} color="#ccc" />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity
                style={styles.filterBtnMain}
                onPress={() => {
                  closeSuggestions();
                  setIsFilterVisible(true);
                }}
              >
                <Ionicons name="options-outline" size={24} color="#fff" />
                {Object.keys(activeFilters).length > 0 && <View style={styles.filterBadge} />}
              </TouchableOpacity>

              {showSuggestions && searchQuery.trim().length > 0 ? (
                <SearchCategorySuggestions
                  query={searchQuery}
                  onSelect={handleSelectSuggestedCategory}
                  onDropdownPressIn={() => {
                    if (searchBlurRef.current) clearTimeout(searchBlurRef.current);
                    selectingSuggestionRef.current = true;
                    requestAnimationFrame(() => searchInputRef.current?.focus());
                  }}
                />
              ) : null}
              </View>
            </View>
          </View>

          <View style={styles.categoriesSection}>
            <CategoryList
              activeCategoryId={activeCategory || 'all'}
              onSelectCategory={(id) => handleCategorySelect(id === 'all' ? null : id)}
            />
          </View>
        </View>

        {showSuggestions && searchQuery.trim().length > 0 ? (
          <Pressable
            style={[styles.suggestionsBackdrop, { top: headerHeight }]}
            onPress={closeSuggestions}
          />
        ) : null}

        <FlatList
          data={loading ? ([1, 2, 3, 4] as any) : workers}
          scrollEnabled={!showSuggestions}
          keyExtractor={(item, index) => (loading ? `skeleton-${index}` : (item as Worker)._id)}
          renderItem={({ item }) => loading ? (
            <View style={styles.skeletonCard}>
              <View style={styles.skeletonContent}>
                <Skeleton width={48} height={48} borderRadius={24} />
                <View style={styles.skeletonInfo}>
                  <Skeleton width="60%" height={18} borderRadius={4} style={{ marginBottom: 8 }} />
                  <Skeleton width="40%" height={14} borderRadius={4} />
                </View>
                <View style={styles.skeletonRight}>
                  <Skeleton width={60} height={22} borderRadius={4} style={{ marginBottom: 8 }} />
                  <Skeleton width={50} height={14} borderRadius={4} />
                </View>
              </View>
            </View>
          ) : (
            <WorkerCard worker={item as Worker} />
          )}
          ListHeaderComponent={renderListHeader}
          contentContainerStyle={[
            styles.listContent,
            showCreateWorkerProfile && styles.listContentWithCta,
            !loading && workers.length === 0 && styles.emptyListContent,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#FF9500"
              colors={["#FF9500"]}
            />
          }
          ListEmptyComponent={
            !loading && workers.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="search-outline" size={56} color="#ccc" />
                <Text style={styles.emptyTitle}>{t('workers.noResults')}</Text>
                <Text style={styles.emptyText}>
                  {t('workers.noResultsHint')}
                </Text>
              </View>
            ) : null
          }
        />

        {showCreateWorkerProfile && (
          <TouchableOpacity
            style={styles.createWorkerBtn}
            activeOpacity={0.85}
            onPress={() => router.push('/worker-register' as any)}
            accessibilityRole="button"
          >
            <LinearGradient
              colors={['#FF9500', '#FFB800']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.createWorkerGradient}
            >
              <Ionicons name="briefcase" size={20} color="#fff" />
              <Text style={styles.createWorkerText}>{t('workers.createWorkerProfile')}</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        )}
      </SafeAreaView>

      <FilterModal
        isVisible={isFilterVisible}
        onClose={() => setIsFilterVisible(false)}
        initialFilters={{
          ...activeFilters,
          city: activeFilters.city || location?.city || '',
        }}
        onApply={handleApplyFilters}
        showLongDistance={true}
      />

      <LocationPickerModal
        visible={isLocationPickerVisible}
        onClose={() => setIsLocationPickerVisible(false)}
      />

    </View>
  );
};

export default WorkersScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  safeArea: {
    flex: 1,
  },
  stickyHeader: {
    zIndex: 20,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    overflow: 'visible',
  },
  searchBlock: {
    position: 'relative',
    zIndex: 300,
    elevation: 300,
    overflow: 'visible',
  },
  suggestionsBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 25,
  },
  listHeader: {
    paddingTop: 4,
  },
  listContent: {
    paddingBottom: 24,
  },
  listContentWithCta: {
    paddingBottom: 96,
  },
  createWorkerBtn: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 16,
    borderRadius: 16,
    backgroundColor: '#FF9500',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 5,
  },
  createWorkerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 54,
    borderRadius: 16,
  },
  createWorkerText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  emptyListContent: {
    flexGrow: 1,
  },
  searchContainer: {
    paddingHorizontal: 20,
    marginBottom: 5,
  },
  searchRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 15,
    paddingHorizontal: 15,
    height: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  filterBtnMain: {
    width: 50,
    height: 50,
    backgroundColor: '#FF9500',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 4,
  },
  filterBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 10,
    height: 10,
    backgroundColor: '#FF4D4D',
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FF9500',
  },
  categoriesSection: {
    width: '100%',
    marginBottom: 0,
    zIndex: 1,
  },
  categoryList: {
    paddingRight: 20,
  },
  resultsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 20,
  },
  resultsCount: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  filterText: {
    fontSize: 14,
    color: '#666',
    fontWeight: 'bold',
  },
  skeletonCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F0F0F0',
  },
  skeletonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  skeletonInfo: {
    flex: 1,
    marginLeft: 12,
  },
  skeletonRight: {
    alignItems: 'flex-end',
    marginLeft: 10,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingVertical: 80,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    textAlign: 'center',
    marginTop: 16,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
});