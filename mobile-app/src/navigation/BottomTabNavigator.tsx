import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleUser, ReceiptText, ShoppingBag, UtensilsCrossed } from 'lucide-react-native';
import { MainTabParamList } from '../types';
import { CafeteriaScreen } from '../screens/CafeteriaScreen';
import { CartScreen } from '../screens/CartScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { cartCount, useCartStore } from '../store/cartStore';
import { colors, fonts } from '../theme';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_BAR_HEIGHT = 56;

export const BottomTabNavigator: React.FC = () => {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);
  const inCart = useCartStore(state => cartCount(state.lines));

  return (
    <View style={styles.container}>
      <Tab.Navigator
        sceneContainerStyle={{ backgroundColor: colors.canvas }}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.ink,
          tabBarInactiveTintColor: colors.ink4,
          tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, marginTop: -2 },
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.line,
            borderTopWidth: StyleSheet.hairlineWidth,
            height: TAB_BAR_HEIGHT + bottomInset,
            paddingTop: 6,
            paddingBottom: bottomInset,
            elevation: 0,
          },
        }}
      >
        <Tab.Screen
          name="CafeteriaTab"
          component={CafeteriaScreen}
          options={{
            tabBarLabel: 'Food',
            tabBarIcon: ({ color }) => <UtensilsCrossed color={color} size={22} strokeWidth={1.75} />,
          }}
        />
        <Tab.Screen
          name="Cart"
          component={CartScreen}
          options={{
            tabBarLabel: 'Cart',
            tabBarIcon: ({ color }) => <ShoppingBag color={color} size={22} strokeWidth={1.75} />,
            tabBarBadge: inCart > 0 ? inCart : undefined,
            tabBarBadgeStyle: { backgroundColor: colors.ink, color: colors.onInk, fontFamily: fonts.medium, fontSize: 11 },
          }}
        />
        <Tab.Screen
          name="Orders"
          component={OrdersScreen}
          options={{
            tabBarLabel: 'Orders',
            tabBarIcon: ({ color }) => <ReceiptText color={color} size={22} strokeWidth={1.75} />,
          }}
        />
        <Tab.Screen
          name="ProfileTab"
          component={ProfileScreen}
          options={{
            tabBarLabel: 'Profile',
            tabBarIcon: ({ color }) => <CircleUser color={color} size={22} strokeWidth={1.75} />,
          }}
        />
      </Tab.Navigator>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
});
