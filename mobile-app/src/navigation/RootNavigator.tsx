import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { AuthNavigator } from './AuthNavigator';
import { BottomTabNavigator } from './BottomTabNavigator';
import { MenuDetailScreen } from '../screens/MenuDetailScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { SessionsScreen } from '../screens/SessionsScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { HandoverScreen } from '../screens/HandoverScreen';
import '../store/campusStore';
import { useAuthStore } from '../store/authStore';
import { colors, fonts } from '../theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const { isAuthenticated, user } = useAuthStore();

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.canvas },
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
        headerTintColor: colors.ink,
        headerBackTitleVisible: false,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      {!isAuthenticated ? (
        <Stack.Screen name="Auth" component={AuthNavigator} options={{ headerShown: false }} />
      ) : user?.role === 'HANDOVER' ? (
        // The handover account only scans and hands food over.
        <Stack.Screen name="Handover" component={HandoverScreen} options={{ headerShown: false }} />
      ) : (
        <>
          <Stack.Screen name="Main" component={BottomTabNavigator} options={{ headerShown: false }} />
          <Stack.Screen name="MenuDetail" component={MenuDetailScreen} options={{ title: '' }} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications' }} />
          <Stack.Screen name="Sessions" component={SessionsScreen} options={{ title: 'Signed-in devices' }} />
          <Stack.Screen name="Handover" component={HandoverScreen} options={{ title: 'Hand over food' }} />
          <Stack.Screen name="History" component={HistoryScreen} options={{ title: 'History' }} />
        </>
      )}
    </Stack.Navigator>
  );
};
