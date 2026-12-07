/// <reference types="node" />
import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';

const ROTATION_MS = 1500;

const app = { bundleId: 'orientationmanager.example' };

export default {
  tests: 'e2e/**/*.e2e.ts',
  targets: [
    {
      name: 'ios',
      engine: mobile({
        platform: 'ios',
        device: process.env.E2E_IOS_DEVICE,
        transition: ROTATION_MS,
      }),
      app,
    },
    {
      name: 'android',
      engine: mobile({
        platform: 'android',
        device: process.env.E2E_ANDROID_DEVICE,
        transition: ROTATION_MS,
      }),
      app,
    },
  ],
  workers: 1,
  retries: 0,
  assertionTimeout: 8000,
} satisfies E2EConfig;
