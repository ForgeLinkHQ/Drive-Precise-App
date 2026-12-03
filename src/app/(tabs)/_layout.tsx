import { Tabs } from 'expo-router';
import { CalendarCheck, Car, Crown, House, User } from 'lucide-react-native';
import { Platform } from 'react-native';

import { useSettings } from '@/lib/settings';
import { todayISO } from '@/lib/dates';
import { coveringBooking } from '@/lib/schedule';
import { useData } from '@/lib/store';

export default function TabLayout() {
  const { colors, scale, settings } = useSettings();
  const { quotes, due, bookings } = useData();
  const waiting = quotes.filter((q) => q.status === 'awaiting').length;
  const today = todayISO();
  const urgent = due.filter((d) => d.status === 'overdue' && !coveringBooking(d, bookings, today)).length;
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
          tabBarAccessibilityLabel: `Home${waiting ? `, ${waiting} repair quote waiting` : ''}${urgent ? `, ${urgent} overdue` : ''}`,
        }}
      />
      <Tabs.Screen name="garage" options={{ title: 'Garage', tabBarIcon: ({ color }) => <Car color={color} size={size} /> }} />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: ({ color }) => <CalendarCheck color={color} size={size} /> }} />
      <Tabs.Screen name="club" options={{ title: 'Club', tabBarIcon: ({ color }) => <Crown color={color} size={size} /> }} />
      <Tabs.Screen name="me" options={{ title: 'Me', tabBarIcon: ({ color }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
