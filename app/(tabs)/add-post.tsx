import { Redirect } from 'expo-router';

// Placeholder tab that reserves the center slot of the bottom navigation.
export default function AddPostTab() {
  return <Redirect href="/(tabs)" />;
}
