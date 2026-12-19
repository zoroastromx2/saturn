import { describe, it, expect } from 'vitest';
import { FRingSimulator } from '../src/core/FRingSimulator.js';

function createScene() {
  return {
    children: [],
    add(object) {
      this.children.push(object);
    }
  };
}

describe('FRingSimulator - presets de calidad', () => {
  it('reduce la cantidad de asteroides en los presets bajos y cae a high si el preset es inválido', () => {
    const expectedCounts = [
      ['low', 4000],
      ['medium', 9000],
      ['high', 15000],
      ['desconocido', 15000]
    ];

    for (const [tier, expected] of expectedCounts) {
      const scene = createScene();
      const simulator = new FRingSimulator(scene, null, 10000, tier);

      expect(simulator.mesh.count).toBe(expected);
      expect(simulator.mesh.geometry.getAttribute('aOrbitRadius').count).toBe(expected);
      expect(scene.children).toContain(simulator.mesh);
    }
  });
});
