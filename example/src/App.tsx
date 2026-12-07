import { useRef, useState, useSyncExternalStore } from 'react';
import {
  DevSettings,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  addDeviceOrientationListener,
  addInterfaceOrientationListener,
  addLockListener,
  getDeviceOrientation,
  getInterfaceOrientation,
  getLockedMask,
  isAutoRotateEnabled,
  lock,
  unlock,
  useDeviceOrientation,
  useInterfaceOrientation,
  useLockedMask,
  useOrientationLock,
  type OrientationMask,
  type Subscription,
} from 'react-native-orientation-manager';

const MASKS: OrientationMask[] = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
  'all-but-upside-down',
  'all',
];

type Heard = { count: number; last: string };
const NOTHING_HEARD: Heard = { count: 0, last: '-' };

let taps = 0;
const tapListeners = new Set<() => void>();

/** Every press bumps the `taps` row, so a test can tell a tap that landed from one the OS dropped. */
function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      testID={`btn-${title}`}
      onPress={() => {
        taps += 1;
        tapListeners.forEach((l) => l());
        onPress();
      }}
      style={styles.button}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
}

function TapCount() {
  const count = useSyncExternalStore(
    (listener) => {
      tapListeners.add(listener);
      return () => tapListeners.delete(listener);
    },
    () => taps
  );
  return <Row id="taps">{`Taps: ${count}`}</Row>;
}

function Row({ id, children }: { id: string; children: string }) {
  return (
    <Text testID={id} style={styles.row}>
      {children}
    </Text>
  );
}

function ScreenLock({ id, mask }: { id: string; mask: OrientationMask }) {
  useOrientationLock(mask);
  return <Row id={`screen-lock-${id}`}>{`Screen lock ${id}: ${mask}`}</Row>;
}

function useHeard() {
  const [heard, setHeard] = useState(NOTHING_HEARD);
  const record = (value: string) =>
    setHeard((prev) => ({ count: prev.count + 1, last: value }));
  return [heard, record, () => setHeard(NOTHING_HEARD)] as const;
}

export default function App() {
  const { width, height } = useWindowDimensions();
  const interfaceOrientation = useInterfaceOrientation();
  const deviceOrientation = useDeviceOrientation();
  const lockedMask = useLockedMask();
  const [autoRotate, setAutoRotate] = useState(isAutoRotateEnabled);
  const [getters, setGetters] = useState('-');
  const [lockA, setLockA] = useState<OrientationMask | null>(null);
  const [lockB, setLockB] = useState(false);
  const [heardLock, recordLock, clearLock] = useHeard();
  const [heardInterface, recordInterface, clearInterface] = useHeard();
  const [heardDevice, recordDevice, clearDevice] = useHeard();
  const subscriptions = useRef<Subscription[]>([]);

  const removeListeners = () => {
    subscriptions.current.forEach((s) => s.remove());
    subscriptions.current = [];
  };
  const addListeners = () => {
    removeListeners();
    subscriptions.current = [
      addLockListener((mask) => recordLock(mask ?? 'none')),
      addInterfaceOrientationListener(recordInterface),
      addDeviceOrientationListener(recordDevice),
    ];
  };
  const resetCounters = () => {
    clearLock();
    clearInterface();
    clearDevice();
  };
  const reset = () => {
    removeListeners();
    resetCounters();
    setLockA(null);
    setLockB(false);
    setGetters('-');
    unlock();
  };

  const landscape = width > height;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        landscape ? styles.landscape : styles.portrait,
      ]}
    >
      <View style={styles.status}>
        <Row id="interface">{`Interface: ${interfaceOrientation}`}</Row>
        <Row id="device">{`Device: ${deviceOrientation}`}</Row>
        <Row id="locked">{`Locked: ${lockedMask ?? 'none'}`}</Row>
        <Row id="auto-rotate">{`Auto-rotate: ${String(autoRotate)}`}</Row>
        <Row id="getters">{`Getters: ${getters}`}</Row>
        <Row id="listener-lock">{`Lock events: ${heardLock.count}:${heardLock.last}`}</Row>
        <Row id="listener-interface">{`Interface events: ${heardInterface.count}:${heardInterface.last}`}</Row>
        <TapCount />
        <Row id="listener-device">{`Device events: ${heardDevice.count}:${heardDevice.last}`}</Row>
        {lockA && <ScreenLock id="a" mask={lockA} />}
        {lockB && <ScreenLock id="b" mask="landscape-left" />}
      </View>
      <View style={styles.buttons}>
        {MASKS.map((mask) => (
          <Button key={mask} title={mask} onPress={() => lock(mask)} />
        ))}
        <Button title="unlock" onPress={unlock} />
        <Button title="reset" onPress={reset} />
        <Button title="mount-a" onPress={() => setLockA('landscape-right')} />
        <Button title="unmount-a" onPress={() => setLockA(null)} />
        <Button
          title="a-to-portrait"
          onPress={() => setLockA((mask) => mask && 'portrait')}
        />
        <Button title="mount-b" onPress={() => setLockB(true)} />
        <Button title="unmount-b" onPress={() => setLockB(false)} />
        <Button title="add-listeners" onPress={addListeners} />
        <Button title="remove-listeners" onPress={removeListeners} />
        <Button title="reset-counters" onPress={resetCounters} />
        <Button
          title="read-getters"
          onPress={() =>
            setGetters(
              `${getInterfaceOrientation()}|${getDeviceOrientation()}|${getLockedMask() ?? 'none'}`
            )
          }
        />
        <Button
          title="lock-burst"
          onPress={() => {
            lock('landscape');
            lock('portrait-upside-down');
            lock('portrait');
          }}
        />
        <Button title="reload-js" onPress={() => DevSettings.reload()} />
        <Button
          title="refresh-auto-rotate"
          onPress={() => setAutoRotate(isAutoRotateEnabled())}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  portrait: { paddingHorizontal: 16, paddingTop: 64, paddingBottom: 24 },
  landscape: {
    flexDirection: 'row',
    paddingHorizontal: 64,
    paddingTop: 56,
    paddingBottom: 16,
  },
  status: { gap: 2, minWidth: 220 },
  row: { fontSize: 13 },
  buttons: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: {
    backgroundColor: '#2a5bd7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  buttonText: { color: 'white', fontSize: 12 },
});
