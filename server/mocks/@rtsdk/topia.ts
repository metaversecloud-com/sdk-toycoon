// Jest stand-in for the Topia SDK (jest.config.ts maps @rtsdk/topia here), so tests never call the real API.
// Tests mock the factories' methods they need; __mock lets a test check what World.create was called with.
export const fireToast = jest.fn().mockResolvedValue({ success: true });

export class Topia {
  constructor(_opts: any) {}
}

export class AssetFactory {
  constructor(_topia: any) {}
}

export class DroppedAssetFactory {
  constructor(_topia: any) {}
}

export class EcosystemFactory {
  constructor(_topia: any) {}
}

export class UserFactory {
  constructor(_topia: any) {}
}

export class VisitorFactory {
  constructor(_topia: any) {}
}

export class WorldFactory {
  constructor(_topia: any) {}
  create(slug: string, opts: any) {
    (__mock as any).lastWorldCreateArgs = { slug, opts };
    return { fireToast };
  }
}

export class WorldActivityFactory {
  constructor(_topia: any) {}
}

export const __mock = {
  fireToast,
  lastWorldCreateArgs: null as any,
  reset() {
    fireToast.mockClear();
    this.lastWorldCreateArgs = null;
  },
};
