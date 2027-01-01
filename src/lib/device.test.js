import { describe, expect, it } from 'vitest';
import { deviceInfo, weakDeviceReason } from './device';

describe('3D device check', () => {
  it('says nothing when the browser reports nothing', () => {
    expect(weakDeviceReason(deviceInfo({}))).toBeNull();
    expect(weakDeviceReason(deviceInfo(undefined))).toBeNull();
  });

  it('warns below 8 GB of memory and names the amount', () => {
    expect(weakDeviceReason(deviceInfo({ deviceMemory: 4, hardwareConcurrency: 8 }))).toMatch(/about 4 GB/);
    expect(weakDeviceReason(deviceInfo({ deviceMemory: 8, hardwareConcurrency: 8 }))).toBeNull();
  });

  it('warns on a processor with fewer than 4 cores', () => {
    expect(weakDeviceReason(deviceInfo({ hardwareConcurrency: 2 }))).toMatch(/small processor/);
  });
});
