import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MenuSort } from '../services/cafeteria.service';
import { colors, radius, spacing } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';

export type Allergen = 'dairy' | 'nuts' | 'gluten';

export interface FoodFilters {
  vegOnly: boolean;
  avoid: Allergen[];
  sort: MenuSort;
}

export const NO_FILTERS: FoodFilters = { vegOnly: false, avoid: [], sort: 'name' };

/** How many choices differ from the defaults, shown on the Filters button. */
export const activeFilterCount = (f: FoodFilters) => Number(f.vegOnly) + f.avoid.length + Number(f.sort !== NO_FILTERS.sort);

const SORTS: { value: MenuSort; label: string }[] = [
  { value: 'name', label: 'A–Z' },
  { value: 'popular', label: 'Popular' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'calories', label: 'Fewest calories' },
];

const ALLERGENS: { value: Allergen; label: string }[] = [
  { value: 'dairy', label: 'Dairy-free' },
  { value: 'nuts', label: 'Nut-free' },
  { value: 'gluten', label: 'Gluten-free' },
];

const Choice: React.FC<{ label: string; selected: boolean; onPress: () => void }> = ({ label, selected, onPress }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected }}
    style={[styles.chip, selected && styles.chipSelected]}
  >
    <AppText variant="label" tone={selected ? 'onInk' : 'ink2'}>
      {label}
    </AppText>
  </Pressable>
);

const Group: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <View style={styles.group}>
    <AppText variant="label" tone="ink3">
      {title}
    </AppText>
    <View style={styles.wrap}>{children}</View>
  </View>
);

interface Props {
  visible: boolean;
  filters: FoodFilters;
  resultCount: number;
  onChange: (filters: FoodFilters) => void;
  onClose: () => void;
}

export const MenuFilterSheet: React.FC<Props> = ({ visible, filters, resultCount, onChange, onClose }) => {
  const insets = useSafeAreaInsets();
  const toggle = (value: Allergen) =>
    onChange({
      ...filters,
      avoid: filters.avoid.includes(value) ? filters.avoid.filter(a => a !== value) : [...filters.avoid, value],
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close filters" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.header}>
          <AppText variant="heading">Filters</AppText>
          <Pressable onPress={() => onChange(NO_FILTERS)} hitSlop={8} accessibilityRole="button">
            <AppText variant="label">Clear all</AppText>
          </Pressable>
        </View>
        <ScrollView>
          <Group title="Diet">
            <Choice label="Veg only" selected={filters.vegOnly} onPress={() => onChange({ ...filters, vegOnly: !filters.vegOnly })} />
          </Group>
          <Group title="Avoid">
            {ALLERGENS.map(a => (
              <Choice key={a.value} label={a.label} selected={filters.avoid.includes(a.value)} onPress={() => toggle(a.value)} />
            ))}
          </Group>
          <Group title="Sort by">
            {SORTS.map(s => (
              <Choice key={s.value} label={s.label} selected={filters.sort === s.value} onPress={() => onChange({ ...filters, sort: s.value })} />
            ))}
          </Group>
        </ScrollView>
        <Button title={`Show ${resultCount} ${resultCount === 1 ? 'dish' : 'dishes'}`} onPress={onClose} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '75%',
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  group: { gap: spacing.sm, marginBottom: spacing.xl },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.full,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
});
