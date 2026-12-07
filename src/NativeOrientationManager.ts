import {
  TurboModuleRegistry,
  type CodegenTypes,
  type TurboModule,
} from 'react-native';

export type Orientation =
  'portrait' | 'portrait-upside-down' | 'landscape-left' | 'landscape-right';

export type DeviceOrientation =
  | 'portrait'
  | 'portrait-upside-down'
  | 'landscape-left'
  | 'landscape-right'
  | 'face-up'
  | 'face-down'
  | 'unknown';

export type OrientationMask =
  | 'portrait'
  | 'portrait-upside-down'
  | 'landscape'
  | 'landscape-left'
  | 'landscape-right'
  | 'all-but-upside-down'
  | 'all';

export type LockChangeEvent = {
  mask: OrientationMask | null;
};

export interface Spec extends TurboModule {
  lock(mask: OrientationMask): void;
  unlock(): void;
  getInterfaceOrientation(): Orientation;
  getDeviceOrientation(): DeviceOrientation;
  getLockedMask(): OrientationMask | null;
  isAutoRotateEnabled(): boolean;

  readonly onInterfaceOrientationChange: CodegenTypes.EventEmitter<Orientation>;
  readonly onDeviceOrientationChange: CodegenTypes.EventEmitter<DeviceOrientation>;
  readonly onLockChange: CodegenTypes.EventEmitter<LockChangeEvent>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('OrientationManager');
