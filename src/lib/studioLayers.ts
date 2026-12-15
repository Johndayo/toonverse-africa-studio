export const MAX_STUDIO_LAYERS = 20;

export const canAddStudioLayer = (currentLayerCount: number) => currentLayerCount < MAX_STUDIO_LAYERS;