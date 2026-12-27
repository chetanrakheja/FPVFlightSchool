import type { V3 } from './world';

/** Models made by somebody else, by the name of their file in public/props. `solid` lists what the drone can hit: middle and size of each box. */
export const MODELS = {
  rickshaw: { name: 'Mumbai Auto-Rickshaw', page: 'https://polyfork.dev/asset/mumbai-auto-rickshaw-e397c9', solid: [[[0, 0.85, 0], [1.3, 1.7, 2.6]]] },
  taxi: { name: 'Mumbai Black-and-Yellow Taxi', page: 'https://polyfork.dev/asset/mumbai-black-and-yellow-85934e', solid: [[[0, 0.52, 0], [1.76, 1.04, 3.6]], [[0, 1.4, 0.1], [1.4, 0.7, 2.1]]] },
  vadapav: { name: 'Mumbai Vada Pav Cart', page: 'https://polyfork.dev/asset/mumbai-vada-pav-cart-df37ef', solid: [[[0, 0.62, 0], [2, 1.24, 1.12]], [[0, 2.05, 0], [2, 0.22, 1.12]]] },
  teastall: { name: 'Mumbai Paan and Tea Kiosk', page: 'https://polyfork.dev/asset/mumbai-paan-and-tea-e5da20', solid: [[[0, 1.2, 0], [1.6, 2.4, 1.2]], [[0, 2.05, 1], [1.6, 0.35, 0.8]]] },
} satisfies Record<string, { name: string; page: string; solid: [V3, V3][] }>;
export type ModelId = keyof typeof MODELS;
export const modelSolids = (id: ModelId): [V3, V3][] => MODELS[id].solid as [V3, V3][];
