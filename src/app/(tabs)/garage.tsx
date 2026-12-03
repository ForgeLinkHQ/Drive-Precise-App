import { useRouter } from 'expo-router';
import { Car, Plus, Users } from 'lucide-react-native';

import { Button, Card, Empty, IconButton, ListRow, Screen, Section } from '@/components/ui';
import { VehicleCard } from '@/components/vehicle';
import { useData } from '@/lib/store';

export default function Garage() {
  const router = useRouter();
  const { vehicles, due, bookings } = useData();
  const mine = vehicles.filter((v) => !v.isFamily);
  const family = vehicles.filter((v) => v.isFamily);
  const card = (v: (typeof vehicles)[number]) => (
    <VehicleCard key={v.id} v={v} items={due.filter((d) => d.vehicleId === v.id)} onPress={() => router.push(`/vehicle/${v.id}`)} bookings={bookings} />
  );

  return (
    <Screen
      title="Garage"
      subtitle={vehicles.length ? `${vehicles.length} car${vehicles.length > 1 ? 's' : ''} looked after` : undefined}
      right={<IconButton icon={Plus} label="Add a car" onPress={() => router.push('/vehicle/add')} />}
    >
      {vehicles.length === 0 ? (
        <Empty
          icon={Car}
          title="No cars yet"
          body="Add yours and any family cars. We’ll keep an eye on every MOT, tax, insurance and service date."
          action={<Button title="Add a car" icon={Plus} onPress={() => router.push('/vehicle/add')} />}
        />
      ) : null}
      {mine.length ? <Section title="My cars">{mine.map(card)}</Section> : null}
      {family.length ? <Section title="Family cars">{family.map(card)}</Section> : null}
      {vehicles.length ? (
        <Section>
          <Button title="Add another car" icon={Plus} variant="secondary" onPress={() => router.push('/vehicle/add')} />
        </Section>
      ) : null}
      <Section title="Family">
        <Card>
          <ListRow
            icon={Users}
            title="Share your garage"
            sub="Let your partner or family see the same cars and reminders"
            onPress={() => router.push('/family')}
          />
        </Card>
      </Section>
    </Screen>
  );
}
