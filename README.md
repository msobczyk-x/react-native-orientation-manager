# react-native-orientation-manager

Lock and observe screen orientation on iOS and Android. Built as a TurboModule for the React Native New Architecture. It replaces [`react-native-orientation-locker`](https://github.com/wonday/react-native-orientation-locker).

- Typed values instead of string constants, getters that return right away, listeners that return a subscription
- Hooks, including a screen-scoped lock that restores the previous lock on unmount
- No native setup. Works with SceneDelegate apps, Swift `AppDelegate` apps and Objective-C `AppDelegate.mm` apps

## Requirements

- React Native 0.80 or newer with the New Architecture (the old architecture is not supported)
- iOS 15.1+, Android 7.0+ (API 24)

## Installation

```sh
yarn add react-native-orientation-manager
cd ios && pod install
```

There is nothing to add to `AppDelegate`, `SceneDelegate`, `MainActivity` or the Expo config.

### Expo

The library needs a development build. Expo Go can't load it. The config plugin is optional. Use it to choose the orientations the app allows while nothing is locked:

```json
{
  "expo": {
    "plugins": [
      ["react-native-orientation-manager", { "orientation": "all-but-upside-down" }]
    ]
  }
}
```

`orientation` takes any `OrientationMask`. It overrides Expo's own `orientation` field. Expo's field only offers `portrait`, `landscape` and `default`. On iOS the plugin writes `UISupportedInterfaceOrientations` for iPhone and iPad. On Android it sets `screenOrientation` on the main activity to a value that respects the system auto-rotate toggle.

| `orientation` | iOS | Android |
| --- | --- | --- |
| `portrait` | Portrait | `portrait` |
| `portrait-upside-down` | PortraitUpsideDown | `reversePortrait` |
| `landscape` | LandscapeLeft, LandscapeRight | `userLandscape` |
| `landscape-left` | LandscapeLeft | `reverseLandscape` |
| `landscape-right` | LandscapeRight | `landscape` |
| `all-but-upside-down` | Portrait, LandscapeLeft, LandscapeRight | `user` |
| `all` | all four | `fullUser` |

Without options the plugin changes nothing. Locks work either way, because a lock overrides these settings at runtime. To make locks work on iPad, also set `"ios": { "requireFullScreen": true }`, see Platform notes.

## Usage

```tsx
import {
  lock,
  unlock,
  useInterfaceOrientation,
  useOrientationLock,
} from 'react-native-orientation-manager';

function VideoPlayerScreen() {
  // Landscape while this screen is mounted; the previous lock comes back on unmount.
  useOrientationLock('landscape');
  const orientation = useInterfaceOrientation();
  return <Player fullscreen={orientation !== 'portrait'} />;
}

// App-wide lock, for example at startup:
lock('portrait');
// ...and release it:
unlock();
```

## API

### Types

```ts
type Orientation = 'portrait' | 'portrait-upside-down' | 'landscape-left' | 'landscape-right';
type DeviceOrientation = Orientation | 'face-up' | 'face-down' | 'unknown';
type OrientationMask =
  | 'portrait' | 'portrait-upside-down'
  | 'landscape' | 'landscape-left' | 'landscape-right'
  | 'all-but-upside-down' | 'all';
```

### Functions

| Function | Returns | Description |
| --- | --- | --- |
| `lock(mask)` | `void` | Sets the app-wide lock. |
| `unlock()` | `void` | Clears the app-wide lock. Screen locks from `useOrientationLock` stay active. |
| `getInterfaceOrientation()` | `Orientation` | The orientation the UI is shown in. |
| `getDeviceOrientation()` | `DeviceOrientation` | How the device is physically held, even when the UI is locked. |
| `getLockedMask()` | `OrientationMask \| null` | The lock applied natively, or `null`. Locks apply asynchronously, so read it from `addLockListener` or `useLockedMask` right after calling `lock()`. |
| `isAutoRotateEnabled()` | `boolean` | Android: the system auto-rotate setting. iOS: always `true`. |
| `addInterfaceOrientationListener(fn)` | `Subscription` | Called when the UI orientation changes. |
| `addDeviceOrientationListener(fn)` | `Subscription` | Called when the physical orientation changes. |
| `addLockListener(fn)` | `Subscription` | Called with the new mask (or `null`) when the lock changes. |

`Subscription` has a single `remove()` method.

### Hooks

| Hook | Description |
| --- | --- |
| `useInterfaceOrientation()` | Current `Orientation`; re-renders on change. |
| `useDeviceOrientation()` | Current `DeviceOrientation`; re-renders on change. |
| `useLockedMask()` | Current `OrientationMask \| null`; re-renders on change. |
| `useOrientationLock(mask)` | Locks while the component is mounted. |

### How locks combine

The most recently mounted `useOrientationLock` wins. Unmounting it brings back the one before, and with none mounted the app-wide `lock()` applies. With no lock at all, the app follows its own configuration: Info.plist and any `supportedInterfaceOrientationsForWindow` override on iOS, the activity's `screenOrientation` on Android.

With React Navigation, screens stay mounted under the one on top. Put the hook in a component that renders only while the screen is focused, or call `lock`/`unlock` from `useFocusEffect`.

## Left and right

`landscape-left` and `landscape-right` follow iOS's interface naming on both platforms, and the device orientation uses the same names. When the UI follows the device, the two values match.

| Value | iOS | Android | Device held |
| --- | --- | --- | --- |
| `landscape-right` | `UIInterfaceOrientationLandscapeRight` | `SCREEN_ORIENTATION_LANDSCAPE` | turned counter-clockwise, top edge on the left |
| `landscape-left` | `UIInterfaceOrientationLandscapeLeft` | `SCREEN_ORIENTATION_REVERSE_LANDSCAPE` | turned clockwise, top edge on the right |

## Platform notes

- **iOS, how it works.** When the module loads, it adds `application:supportedInterfaceOrientationsForWindow:` to your app delegate, or wraps your existing one. UIKit asks the app delegate this question in SceneDelegate apps too. While nothing is locked, your own implementation (or Info.plist) still decides.
- **iOS, iPad multitasking.** iPadOS ignores orientation locks for apps that support multitasking (Split View, Stage Manager). Set `UIRequiresFullScreen` to `true` in Info.plist (in Expo, `ios.requireFullScreen`) to opt out of multitasking.
- **iOS, upside-down on iPhone.** Face ID iPhones never show the UI upside-down, so `portrait-upside-down` has no visible effect there.
- **Android, flat device.** `getDeviceOrientation()` returns `unknown` when the device lies flat. `face-up` and `face-down` are iOS only.
- **Android, unlocking.** `unlock()` restores the orientation the activity had before the first lock. That is usually `unspecified`, which follows the system auto-rotate toggle.

## Migrating from react-native-orientation-locker

| orientation-locker | this library |
| --- | --- |
| `Orientation.lockToPortrait()` | `lock('portrait')` |
| `lockToLandscape()` | `lock('landscape')` |
| `lockToLandscapeLeft()` | `lock('landscape-left')` (check the side, see Left and right) |
| `lockToLandscapeRight()` | `lock('landscape-right')` |
| `lockToPortraitUpsideDown()` | `lock('portrait-upside-down')` |
| `lockToAllOrientationsButUpsideDown()` | `lock('all-but-upside-down')` |
| `unlockAllOrientations()` | `unlock()` |
| `getOrientation(cb)` | `getInterfaceOrientation()` |
| `getDeviceOrientation(cb)` | `getDeviceOrientation()` |
| `getAutoRotateState(cb)` | `isAutoRotateEnabled()` |
| `isLocked()` | `getLockedMask() !== null` |
| `addOrientationListener(cb)` | `addInterfaceOrientationListener(cb)` |
| `addDeviceOrientationListener(cb)` | `addDeviceOrientationListener(cb)` |
| `addLockListener(cb)` | `addLockListener(cb)` |
| `removeOrientationListener(cb)` | `subscription.remove()` |
| `<OrientationLocker orientation={PORTRAIT} />` | `useOrientationLock('portrait')` |
| `useOrientationChange(cb)` | `useInterfaceOrientation()` |
| AppDelegate `supportedInterfaceOrientationsForWindow` edit | remove it, or keep it as your unlocked default |

Values are lowercase and hyphenated: `'landscape-left'`, not `'LANDSCAPE-LEFT'`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
