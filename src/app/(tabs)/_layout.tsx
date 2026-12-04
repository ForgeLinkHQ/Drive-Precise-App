import { Tabs } from 'expo-router';
import { CalendarCheck, Crown, House, User } from 'lucide-react-native';
import { Platform } from 'react-native';

import { useSettings } from '@/lib/settings';
import { bookingFor } from '@/components/vehicle';
import { useData } from '@/lib/store';

export default function TabLayout() {
  const { colors, scale, settings } = useSettings();
  const { snapshot } = useData();
  const waiting = snapshot?.quotes.filter((q) => q.canDecide).length ?? 0;
  const bookings = snapshot?.bookings ?? [];
  const urgent = snapshot?.vehicles.flatMap((v) => v.due).filter((d) => d.status === 'overdue' && !bookingFor(d, bookings)).length ?? 0;
  const size = 24 * Math.min(scale, 1.2);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.goldText,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: settings.highContrast ? 2 : 1,
          minHeight: Platform.OS === 'web' ? 68 : undefined,
        },
        tabBarLabelStyle: { fontSize: 12 * Math.min(scale, 1.3), fontWeight: '700' },
        tabBarItemStyle: { minHeight: 52 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <House color={color} size={size} />,
          tabBarBadge: waiting || urgent ? waiting + urgent : undefined,
          tabBarAccessibilityLabel: `Home${waiting ? `, ${waiting} quote waiting` : ''}${urgent ? `, ${urgent} overdue` : ''}`,
        }}
      />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: ({ color }) => <CalendarCheck color={color} size={size} /> }} />
      <Tabs.Screen name="club" options={{ title: 'Club', tabBarIcon: ({ color }) => <Crown color={color} size={size} /> }} />
      <Tabs.Screen name="me" options={{ title: 'Me', tabBarIcon: ({ color }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
