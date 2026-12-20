import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { group, pipe } from './kit.js';
import { fountain } from './plan.js';

export async function carvedSwans(bytes) {
  const { scene } = await new GLTFLoader().parseAsync(bytes, '');
  scene.traverse(part => {
    if (part.material?.name === 'glass') part.material.name = 'basin';
  });
  return scene;
}

export function installSwans(parent, use, sculpture) {
  const base = group(parent, 0, 0, fountain.z);
  base.add(sculpture);
  const jets = [-1, 1].map(side => {
    const path = Array.from({ length: 31 }, (_, i) => {
      const t = 0.5966 * i / 30;
      return [side * (0.15 + 0.68 * t), 2.821 - 4.905 * t * t, 0.247 + 1.14 * t];
    });
    return pipe(base, path, 0.019, 0xdefbea, 'glass', 34);
  });
  use({ id: 'swan-fountain', kind: 'fountain', root: base, open: true, animate(t) {
    for (const jet of jets) jet.visible = t > 0.15;
  } });
}
