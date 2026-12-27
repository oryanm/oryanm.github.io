import { expect, test } from 'vitest';
import { drawnInSoftware, pictureScale } from './crt';

test.each([
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)', true],
  ['llvmpipe (LLVM 17.0.6, 256 bits)', true],
  ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', true],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)', false],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1), or similar', false],
  ['Apple GPU', false],
])('%s draws in software: %s', (renderer, software) => {
  expect(drawnInSoftware(renderer)).toBe(software);
});

test('the picture of the text is twice the size of the window, but never larger than the graphics card takes', () => {
  expect(1280 * pictureScale(1280, 720, 16_384)).toBe(2560);
  expect(11_520 * pictureScale(11_520, 6000, 16_384)).toBe(16_384);
  expect(6000 * pictureScale(400, 6000, 8192)).toBe(8192);
});
