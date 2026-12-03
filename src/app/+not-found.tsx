import { useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';

import { Button, Empty, Screen } from '@/components/ui';

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen>
      <Empty
        icon={Compass}
        title="That page has moved"
        body="Let’s get you back to your cars."
        action={<Button title="Go home" onPress={() => router.replace('/')} />}
      />
    </Screen>
  );
}
